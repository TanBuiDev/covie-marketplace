package vn.covie.auth.acceptance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.utility.DockerImageName;
import software.amazon.awssdk.services.s3.*;
import software.amazon.awssdk.services.s3.model.*;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.auth.credentials.*;
import software.amazon.awssdk.regions.Region;
import vn.covie.media.model.MediaStatus;

@AutoConfigureMockMvc
@org.springframework.context.annotation.Import({MediaObjectStorageAcceptanceTest.TestStorageClients.class, vn.covie.media.storage.IsolatedCatalogU3Configuration.class})
class MediaObjectStorageAcceptanceTest extends AuthAcceptanceSupport {
    static final String BUCKET="media-api-test";
    static final GenericContainer<?> MINIO=new GenericContainer<>(DockerImageName.parse(System.getProperty("covie.test.minio-image",
            "quay.io/minio/minio:RELEASE.2025-04-22T22-12-26Z")))
            .withEnv("MINIO_ROOT_USER","test-access-key").withEnv("MINIO_ROOT_PASSWORD","test-secret-key")
            .withCommand("server","/data").withExposedPorts(9000);
    static { MINIO.start(); }
    static URI endpoint() { return URI.create("http://"+MINIO.getHost()+":"+MINIO.getMappedPort(9000)); }
    @DynamicPropertySource static void storageProperties(DynamicPropertyRegistry registry) {
        registry.add("covie.storage.endpoint",()->endpoint().toString());
        registry.add("covie.storage.public-base-url",()->endpoint()+"/"+BUCKET);
        registry.add("covie.storage.bucket",()->BUCKET);
        registry.add("covie.storage.force-path-style",()->true);
    }
    @Autowired org.springframework.test.web.servlet.MockMvc mvc;
    @Autowired S3Client s3;
    @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
    vn.covie.media.storage.ObjectStorage storage;
    @Autowired vn.covie.media.persistence.MediaAssetRepository media;
    @BeforeEach void prepareBucket() {
        try { s3.headBucket(HeadBucketRequest.builder().bucket(BUCKET).build()); }
        catch(NoSuchBucketException missing) { s3.createBucket(CreateBucketRequest.builder().bucket(BUCKET).build()); }
        catch(S3Exception missing) {
            if(missing.statusCode()!=404) throw missing;
            s3.createBucket(CreateBucketRequest.builder().bucket(BUCKET).build());
        }
    }

    @Test void signedHttpUploadCompletesReadyAndCannotBeOverwrittenOrCompletedByAnotherUser() throws Exception {
        var owner=activeUser("Real upload owner"); var other=activeUser("Real upload outsider");
        String bearer="Bearer "+issuer.issue(owner.getId(),device()).accessToken().value();
        String foreign="Bearer "+issuer.issue(other.getId(),device()).accessToken().value();
        byte[] png=java.util.Base64.getDecoder().decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP4z8DwHwAFAP+JmT0dAAAAAElFTkSuQmCC");
        var upload=createUpload(bearer,png.length);
        assertThat(put(upload,png)).isEqualTo(200);
        UUID id=UUID.fromString(upload.path("mediaId").asText()); String path="/api/v1/media/"+id+"/complete";
        mvc.perform(post(path).header("Authorization",foreign).header("Idempotency-Key",UUID.randomUUID().toString()))
                .andExpect(status().isNotFound());
        String key=UUID.randomUUID().toString();
        for(int attempt=0;attempt<2;attempt++) mvc.perform(post(path).header("Authorization",bearer).header("Idempotency-Key",key))
                .andExpect(status().isOk()).andExpect(jsonPath("$.mediaId").value(id.toString()));
        var asset=media.findById(id).orElseThrow();
        assertThat(asset.getMediaStatus()).isEqualTo(MediaStatus.READY);
        assertThat(s3.headObject(HeadObjectRequest.builder().bucket(BUCKET).key(asset.getStorageKey()).build()).contentLength()).isEqualTo(png.length);
        assertThat(put(upload,png)).isEqualTo(412);
        assertThat(jdbc.queryForObject("select count(*) from audit_logs where action='MEDIA_UPLOAD_COMPLETED' and entity_id=?",Long.class,id)).isEqualTo(1);
    }

    @Test void invalidObjectMagicFailsAndRemovesOnlyTheRejectedTestObject() throws Exception {
        var owner=activeUser("Invalid upload owner"); String bearer="Bearer "+issuer.issue(owner.getId(),device()).accessToken().value();
        var upload=createUpload(bearer,8); assertThat(put(upload,new byte[]{1,2,3,4,5,6,7,8})).isEqualTo(200);
        UUID id=UUID.fromString(upload.path("mediaId").asText()); String key=UUID.randomUUID().toString();
        for(int attempt=0;attempt<2;attempt++) mvc.perform(post("/api/v1/media/"+id+"/complete")
                .header("Authorization",bearer).header("Idempotency-Key",key)).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("MEDIA_UPLOAD_VERIFICATION_FAILED"));
        var asset=media.findById(id).orElseThrow(); assertThat(asset.getMediaStatus()).isEqualTo(MediaStatus.FAILED);
        assertThatThrownBy(()->s3.headObject(HeadObjectRequest.builder().bucket(BUCKET).key(asset.getStorageKey()).build()))
                .isInstanceOf(S3Exception.class).satisfies(error->assertThat(((S3Exception)error).statusCode()).isEqualTo(404));
    }
    @Test void catalogImageUsesSeparatePrivateBucketAndNormalUploadLifecycle() throws Exception {
        final String catalog = vn.covie.media.storage.IsolatedCatalogU3Configuration.BUCKET;
        createCatalogBucket(catalog);
        var owner = activeUser("U3 upload fixture owner");
        String bearer = "Bearer " + issuer.issue(owner.getId(), device()).accessToken().value();
        byte[] png = java.util.Base64.getDecoder().decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP4z8DwHwAFAP+JmT0dAAAAAElFTkSuQmCC");
        var upload = createUpload(bearer, png.length, "CATALOG_IMAGE");
        assertThat(URI.create(upload.path("uploadUrl").asText()).getPath()).startsWith("/" + catalog + "/u3-catalog/users/");
        assertThat(put(upload, png)).isEqualTo(200);
        UUID id = UUID.fromString(upload.path("mediaId").asText());
        mvc.perform(post("/api/v1/media/" + id + "/complete").header("Authorization", bearer)
                        .header("Idempotency-Key", UUID.randomUUID().toString())).andExpect(status().isOk())
                .andExpect(jsonPath("$.mediaId").value(id.toString()))
                .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.endsWith("/api/v1/media/" + id + "/catalog-preview")));
        var ownerPreview = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .get("/api/v1/media/" + id + "/catalog-preview").header("Authorization", bearer))
                .andExpect(status().isOk()).andReturn().getResponse();
        assertThat(ownerPreview.getContentAsByteArray()).containsExactly(png);
        String storedKey = media.findById(id).orElseThrow().getStorageKey();
        assertThat(media.findById(id).orElseThrow().getMediaStatus()).isEqualTo(MediaStatus.READY);
        assertThat(s3.getObjectAsBytes(GetObjectRequest.builder().bucket(catalog).key(storedKey).build()).asByteArray()).containsExactly(png);
        assertThatThrownBy(() -> s3.headObject(HeadObjectRequest.builder().bucket(BUCKET).key(storedKey).build()))
                .isInstanceOf(S3Exception.class).satisfies(ex -> assertThat(((S3Exception) ex).statusCode()).isEqualTo(404));
        assertThat(put(upload, png)).isEqualTo(412);
    }

    private void createCatalogBucket(String name) {
        try { s3.headBucket(HeadBucketRequest.builder().bucket(name).build()); }
        catch (S3Exception missing) {
            if (missing.statusCode() != 404) throw missing;
            s3.createBucket(CreateBucketRequest.builder().bucket(name).build());
        }
    }

    @Test void ambiguousU3VerificationFailureKeepsBytesAndAllowsRetryWithSameKey() throws Exception {
        final String catalog = vn.covie.media.storage.IsolatedCatalogU3Configuration.BUCKET;
        createCatalogBucket(catalog);
        var owner = activeUser("Catalog provider recovery");
        String token = "Bearer " + issuer.issue(owner.getId(), device()).accessToken().value();
        byte[] png = java.util.Base64.getDecoder().decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP4z8DwHwAFAP+JmT0dAAAAAElFTkSuQmCC");
        var upload = createUpload(token, png.length, "CATALOG_IMAGE");
        UUID id = UUID.fromString(upload.path("mediaId").asText());
        String key = media.findById(id).orElseThrow().getStorageKey();
        assertThat(put(upload,png)).isEqualTo(200);
        org.mockito.Mockito.doThrow(S3Exception.builder().statusCode(503).message("local provider fixture").build())
                .doCallRealMethod().when(storage).head(key);
        String idem = UUID.randomUUID().toString(), path = "/api/v1/media/" + id + "/complete";
        mvc.perform(post(path).header("Authorization",token).header("Idempotency-Key",idem))
                .andExpect(status().isServiceUnavailable());
        assertThat(media.findById(id).orElseThrow().getMediaStatus()).isEqualTo(MediaStatus.PENDING_UPLOAD);
        org.mockito.Mockito.verify(storage,org.mockito.Mockito.never()).deleteIfExists(key);
        assertThat(s3.getObjectAsBytes(GetObjectRequest.builder().bucket(catalog).key(key).build()).asByteArray()).containsExactly(png);
        mvc.perform(post(path).header("Authorization",token).header("Idempotency-Key",idem)).andExpect(status().isOk());
        assertThat(media.findById(id).orElseThrow().getMediaStatus()).isEqualTo(MediaStatus.READY);
    }

    @Test void catalogBudgetReservesAtomicallyBeforeGrantingAUrlAndDoesNotBlockAvatars() throws Exception {
        var first = activeUser("Catalog budget fixture one");
        var second = activeUser("Catalog budget fixture two");
        String firstToken = "Bearer " + issuer.issue(first.getId(), device()).accessToken().value();
        String secondToken = "Bearer " + issuer.issue(second.getId(), device()).accessToken().value();
        UUID existing = UUID.randomUUID();
        jdbc.update("""
                insert into media_assets(id,owner_user_id,storage_provider,storage_key,upload_purpose,mime_type,size_bytes,
                       media_status,upload_expires_at,created_at)
                values(?,?,'S3',?,'CATALOG_IMAGE','image/jpeg',7999999900,'FAILED',now(),now())
                """, existing, first.getId(), "u3-catalog/budget-fixture/" + existing);
        var barrier = new java.util.concurrent.CyclicBarrier(2);
        try (var workers = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var results = new java.util.ArrayList<java.util.concurrent.Future<Integer>>();
            for (String token : java.util.List.of(firstToken, secondToken)) {
                results.add(workers.submit(() -> {
                    barrier.await(10, java.util.concurrent.TimeUnit.SECONDS);
                    var response = mvc.perform(post("/api/v1/media/uploads").header("Authorization", token)
                            .contentType(MediaType.APPLICATION_JSON).content(
                            "{\"purpose\":\"CATALOG_IMAGE\",\"contentType\":\"image/jpeg\",\"fileSize\":100}"))
                            .andReturn().getResponse();
                    if (response.getStatus() == 507) assertThat(response.getContentAsString())
                            .contains("MEDIA_UPLOAD_LIMIT_REACHED").doesNotContain("uploadUrl");
                    return response.getStatus();
                }));
            }
            assertThat(java.util.List.of(results.get(0).get(20, java.util.concurrent.TimeUnit.SECONDS),
                    results.get(1).get(20, java.util.concurrent.TimeUnit.SECONDS))).containsExactlyInAnyOrder(201, 507);
        }
        assertThat(jdbc.queryForObject("select sum(size_bytes) from media_assets where storage_key like 'u3-catalog/%'", Long.class))
                .isEqualTo(8_000_000_000L);
        assertThat(createUpload(firstToken, 100, "USER_AVATAR").path("uploadUrl").asText()).isNotBlank();
    }

    private com.fasterxml.jackson.databind.JsonNode createUpload(String bearer,int size) throws Exception {
        return createUpload(bearer, size, "USER_AVATAR");
    }
    private com.fasterxml.jackson.databind.JsonNode createUpload(String bearer,int size,String purpose) throws Exception {
        var response=mvc.perform(post("/api/v1/media/uploads").header("Authorization",bearer).contentType(MediaType.APPLICATION_JSON)
                .content("{\"purpose\":\""+purpose+"\",\"contentType\":\"image/png\",\"fileSize\":"+size+"}"))
                .andExpect(status().isCreated()).andReturn().getResponse();
        return new com.fasterxml.jackson.databind.ObjectMapper().readTree(response.getContentAsString());
    }
    private int put(com.fasterxml.jackson.databind.JsonNode upload,byte[] bytes) throws Exception {
        String url=upload.path("uploadUrl").asText(); assertThat(url).startsWith(endpoint().toString());
        var request=HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20)).PUT(HttpRequest.BodyPublishers.ofByteArray(bytes));
        upload.path("requiredHeaders").fields().forEachRemaining(header->request.header(header.getKey(),header.getValue().asText()));
        return HttpClient.newHttpClient().send(request.build(),HttpResponse.BodyHandlers.discarding()).statusCode();
    }
    @org.springframework.boot.test.context.TestConfiguration static class TestStorageClients {
        static StaticCredentialsProvider credentials() { return StaticCredentialsProvider.create(AwsBasicCredentials.create("test-access-key","test-secret-key")); }
        @org.springframework.context.annotation.Bean @org.springframework.context.annotation.Primary
        S3Client isolatedS3Client() { return S3Client.builder().endpointOverride(endpoint()).region(Region.US_EAST_1)
                .credentialsProvider(credentials()).serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build()).build(); }
        @org.springframework.context.annotation.Bean @org.springframework.context.annotation.Primary
        S3Presigner isolatedS3Presigner() { return S3Presigner.builder().endpointOverride(endpoint()).region(Region.US_EAST_1)
                .credentialsProvider(credentials()).serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build()).build(); }
    }
}
