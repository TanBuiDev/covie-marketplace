package vn.covie.notifications.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import java.util.UUID;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.notifications.model.NotificationType;
import vn.covie.notifications.persistence.NotificationDeliveryRepository;
import vn.covie.notifications.persistence.NotificationRepository;
import vn.covie.support.PostgresIntegrationTest;
import vn.covie.users.model.UserEntity;
import vn.covie.users.persistence.UserRepository;
import vn.covie.shared.outbox.OutboxEventIntent;
import vn.covie.shared.outbox.OutboxEventWriter;
import vn.covie.shared.outbox.OutboxEventRepository;

class NotificationServiceIntegrationTest extends PostgresIntegrationTest {
    @Autowired NotificationService service;
    @Autowired NotificationRepository notifications;
    @Autowired NotificationDeliveryRepository deliveries;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired OutboxEventWriter outbox;
    @Autowired OutboxEventRepository outboxEvents;
    @Autowired org.springframework.transaction.support.TransactionTemplate transactions;
    @Autowired vn.covie.needs.application.NeedScheduledTransitionService expiration;
    @Autowired vn.covie.outbox.application.OutboxProcessor processor;

    @Test
    @Transactional
    void priceNoticeUsesBillingLinkAndSafeCopyWhileRenewalStaysUnchanged() {
        var user = UUID.randomUUID();
        users.saveAndFlush(UserEntity.active(user,"Mail test",Instant.now()));
        jdbc.update("""
            insert into user_identities(id,user_id,provider,provider_subject,email_normalized,verified_at,created_at)
            values(gen_random_uuid(),?,'GOOGLE',?,'seller@example.org',now()-interval '1 day',now()-interval '1 day')
            """,user,user.toString());
        var worker = new OxMailDispatcher(jdbc,new io.micrometer.core.instrument.simple.SimpleMeterRegistry(),
                "smtp.resend.com",465,"resend","placeholder","noreply@notify.covie.tanbui.io.vn","https://example.org");
        var mock = org.mockito.Mockito.mock(org.springframework.mail.javamail.JavaMailSenderImpl.class);
        org.springframework.test.util.ReflectionTestUtils.setField(worker,"sender",mock);
        var local = new NotificationService(jdbc,notifications,deliveries,
                new vn.covie.shared.id.UuidV7Generator(),new vn.covie.shared.time.SystemAppClock(),new com.fasterxml.jackson.databind.ObjectMapper());
        org.springframework.test.util.ReflectionTestUtils.setField(local,"emailEnabled",true);
        var type = NotificationType.BILLING_RENEWAL_REMINDER;
        local.createFromOutbox(null,user,type,"Private","Private","BILLING_PLAN_VERSION",UUID.randomUUID(),
                Map.of("noticeKind","PRICE_CHANGED","planCode","Private","deepLink","https://example.invalid"));
        worker.dispatch();
        local.createFromOutbox(null,user,type,"Private","Private","MERCHANT",UUID.randomUUID(),Map.of("daysBefore",7));
        worker.dispatch();
        worker.dispatch();

        var messages = org.mockito.ArgumentCaptor.forClass(org.springframework.mail.SimpleMailMessage.class);
        org.mockito.Mockito.verify(mock,org.mockito.Mockito.times(2)).send(messages.capture());
        var price = messages.getAllValues().getFirst();
        assertThat(price.getSubject()).isEqualTo("CoVie · Bảng giá thuê bao được cập nhật");
        assertThat(price.getText()).contains("Bảng giá thuê bao", "không tự động thu phí")
                .endsWith("https://example.org/seller/billing")
                .doesNotContain("Private", "gia hạn", "example.invalid", user.toString());
        var reminder = messages.getAllValues().getLast();
        assertThat(reminder.getSubject()).isEqualTo("CoVie · Nhắc gia hạn thuê bao");
        assertThat(reminder.getText()).isEqualTo(
                "Nhắc gia hạn thuê bao.\n\nĐăng nhập CoVie để xem chi tiết tại https://example.org/seller/billing");
    }

    @Test
    @Transactional
    void resendOnlyQueuesNewOptedInEventsAndSendsToVerifiedIdentitiesOnce() {
        var user = UUID.randomUUID();
        users.saveAndFlush(UserEntity.active(user,"Mail test",Instant.now()));
        jdbc.update("""
            insert into user_identities(id,user_id,provider,provider_subject,email_normalized,verified_at,created_at)
            values(gen_random_uuid(),?,'GOOGLE',?,'seller@example.org',now()-interval '1 day',now()-interval '1 day')
            """,user,user.toString());
        service.createFromOutbox(null,user,NotificationType.ORDER_NEW,"Order","Private","ORDER",UUID.randomUUID(),Map.of());
        var worker = new OxMailDispatcher(jdbc,new io.micrometer.core.instrument.simple.SimpleMeterRegistry(),
                "smtp.resend.com",465,"resend","placeholder","noreply@notify.covie.tanbui.io.vn","https://example.org");
        var mock = org.mockito.Mockito.mock(org.springframework.mail.javamail.JavaMailSenderImpl.class);
        org.springframework.test.util.ReflectionTestUtils.setField(worker,"sender",mock);
        worker.dispatch();
        org.mockito.Mockito.verifyNoInteractions(mock);
        var local = new NotificationService(jdbc,notifications,deliveries,
                new vn.covie.shared.id.UuidV7Generator(),new vn.covie.shared.time.SystemAppClock(),new com.fasterxml.jackson.databind.ObjectMapper());
        org.springframework.test.util.ReflectionTestUtils.setField(local,"emailEnabled",true);
        local.createFromOutbox(null,user,NotificationType.CHAT_MESSAGE,"Private","Private","CHAT",UUID.randomUUID(),Map.of());
        local.createFromOutbox(null,user,NotificationType.ORDER_NEW,"Order","Private","ORDER",UUID.randomUUID(),Map.of());
        worker.dispatch();
        worker.dispatch();
        var message=org.mockito.ArgumentCaptor.forClass(org.springframework.mail.SimpleMailMessage.class);
        org.mockito.Mockito.verify(mock).send(message.capture());
        assertThat(message.getValue().getFrom()).isEqualTo("CoVie <noreply@notify.covie.tanbui.io.vn>");
        assertThat(message.getValue().getTo()).containsExactly("seller@example.org");
        assertThat(message.getValue().getText()).doesNotContain("Private");
        org.mockito.Mockito.doThrow(new org.springframework.mail.MailSendException("ambiguous"))
                .when(mock).send(org.mockito.ArgumentMatchers.any(org.springframework.mail.SimpleMailMessage.class));
        local.createFromOutbox(null,user,NotificationType.ORDER_CONFIRMED,"Order","Private","ORDER",UUID.randomUUID(),Map.of());
        worker.dispatch();
        worker.dispatch();
        org.mockito.Mockito.verify(mock,org.mockito.Mockito.times(2)).send(message.capture());
        assertThat(jdbc.queryForObject("""
            select count(*) from notification_deliveries d join notifications n on n.id=d.notification_id
            where n.user_id=? and d.channel='EMAIL' and d.delivery_status='FAILED' and d.failure_code='SMTP_UNCONFIRMED'
            """, Integer.class, user)).isOne();
        jdbc.update("update user_identities set verified_at=null where user_id=?", user);
        local.createFromOutbox(null,user,NotificationType.ORDER_COMPLETED,"Order","Private","ORDER",UUID.randomUUID(),Map.of());
        worker.dispatch();
        org.mockito.Mockito.verifyNoMoreInteractions(mock);
        assertThat(OxMailDispatcher.validRecipient("demo@covie.local")).isFalse();
        assertThat(OxMailDispatcher.validRecipient("x@example.com\r\nBcc: a@example.com")).isFalse();
        assertThat(OxMailDispatcher.configure("smtp.example.invalid",587,"user","placeholder")
                .getJavaMailProperties().getProperty("mail.smtp.starttls.required")).isEqualTo("true");
    }

    @Test
    @Transactional
    void pushRespectsMutedTopicsAndRevocationAndRetiresExpiredDevices() throws Exception {
        var sender = org.mockito.Mockito.mock(WebPushSender.class);
        var endpoint = "https://fcm.googleapis.com/fcm/send/test-only";
        org.mockito.Mockito.when(sender.publicKey()).thenReturn("test");
        org.mockito.Mockito.when(sender.send(endpoint)).thenReturn(201,410);
        var actor = org.mockito.Mockito.mock(vn.covie.auth.security.CurrentActorProvider.class);
        var user = UUID.randomUUID();
        var session = UUID.randomUUID();
        users.saveAndFlush(UserEntity.active(user,"Push test",Instant.now()));
        jdbc.update("""
            insert into auth_sessions(id,user_id,token_family_id,created_at,last_used_at,expires_at)
            values (?,?,gen_random_uuid(),now(),now(),now()+interval '1 day')
            """,session,user);
        org.mockito.Mockito.when(actor.currentActor()).thenReturn(new vn.covie.shared.security.CurrentActor(
                user,java.util.Set.of(vn.covie.shared.security.SystemRole.USER),session));
        var controller = new vn.covie.notifications.api.PushController(actor,jdbc,sender,
                org.mockito.Mockito.mock(org.springframework.data.redis.core.StringRedisTemplate.class));
        var worker = new PushDispatcher(jdbc,sender);
        controller.register(new vn.covie.notifications.api.PushController.Subscription(endpoint));
        assertThat(controller.settings().subscribed()).isTrue();
        controller.preferences(new vn.covie.notifications.api.PushController.Preferences(java.util.Set.of(PushCategory.MESSAGE)));
        service.createFromOutbox(null,user,NotificationType.CHAT_MESSAGE,"Chat","Chat","CHAT",UUID.randomUUID(),Map.of());
        assertThat(jdbc.queryForObject("select count(*) from push_jobs where session_id=?",Integer.class,session)).isZero();
        service.createFromOutbox(null,user,NotificationType.ORDER_NEW,"Order","New","ORDER",UUID.randomUUID(),Map.of());
        worker.dispatch();
        assertThat(controller.latest().getFirst().category()).isEqualTo(PushCategory.NEW_ORDER);
        service.createFromOutbox(null,user,NotificationType.ORDER_FULFILLMENT_UPDATED,"Appointment","Soon","ORDER",
                UUID.randomUUID(),Map.of("appointment",true));
        jdbc.update("update auth_sessions set revoked_at=now(),revocation_reason='LOGOUT' where id=?",session);
        worker.dispatch();
        assertThat(controller.latest()).isEmpty();
        org.mockito.Mockito.verify(sender,org.mockito.Mockito.times(1)).send(endpoint);
        jdbc.update("update auth_sessions set revoked_at=null,revocation_reason=null where id=?",session);
        worker.dispatch();
        assertThat(controller.settings().subscribed()).isFalse();
        assertThat(WebPushSender.supported("https://localhost:9000/test")).isFalse();
        assertThat(WebPushSender.supported("https://fcm.googleapis.com.example.org/send")).isFalse();
        assertThat(PushCategory.of(NotificationType.NEED_RESPONSE_RECEIVED,Map.of())).isEqualTo(PushCategory.QUOTE);
        assertThat(PushCategory.of(NotificationType.ORDER_CONFIRMED,Map.of())).isEqualTo(PushCategory.ORDER_STATUS);
    }

    @Test
    void committedNeedExpirationDispatchesOnePrivateBuyerNotification() {
        UUID buyer = UUID.randomUUID(), category = UUID.randomUUID(), need = UUID.randomUUID();
        Instant now = Instant.now();
        users.saveAndFlush(UserEntity.active(buyer, "Need expiration buyer", now));
        jdbc.update("insert into categories(id,name,slug,catalog_type,status,sort_order) values (?,'Need test',?,'PRODUCT','ACTIVE',0)", category, "need-dispatch-" + category);
        jdbc.update("insert into need_requests(id,buyer_user_id,need_type,category_id,title,query_text,geo_point,location_snapshot,search_radius_meters,request_status,expires_at,created_at,updated_at) values (?,?,'PRODUCT',?,'Need','query',ST_SetSRID(ST_MakePoint(106.7,10.8),4326)::geography,'{}'::jsonb,5000,'ACTIVE',?,?,?)",
                need, buyer, category, java.sql.Timestamp.from(now.minusSeconds(60)), java.sql.Timestamp.from(now.minusSeconds(3600)), java.sql.Timestamp.from(now.minusSeconds(3600)));
        transactions.executeWithoutResult(status -> expiration.expireDueBatch(50));
        UUID eventId = jdbc.queryForObject("select id from outbox_events where aggregate_id=? and event_type='NEED_EXPIRED'", UUID.class, need);
        for (int attempt = 0; attempt < 100; attempt++) {
            if (outboxEvents.findById(eventId).orElseThrow().getStatus() == vn.covie.shared.outbox.OutboxEventStatus.PUBLISHED) break;
            processor.processOne();
        }
        assertThat(outboxEvents.findById(eventId).orElseThrow().getStatus()).isEqualTo(vn.covie.shared.outbox.OutboxEventStatus.PUBLISHED);
        var notification = notifications.findBySourceOutboxEventIdAndUserIdAndNotificationType(eventId, buyer, NotificationType.NEED_EXPIRED).orElseThrow();
        assertThat(notification.getPayload().get("needRequestId").asText()).isEqualTo(need.toString());
        assertThat(notification.getPayload().toString()).doesNotContain("latitude", "longitude", "address", "geo");
        assertThat(jdbc.queryForObject("select count(*) from notifications where source_outbox_event_id=?", Long.class, eventId)).isEqualTo(1L);
        assertThat(jdbc.queryForObject("select count(*) from notification_deliveries where notification_id=?", Long.class, notification.getId())).isEqualTo(1L);
    }

    @Test @Transactional
    void retryForSameNeedEventCreatesOneNotificationAndOneInAppDeliveryWithoutBuyerLocation() {
        UUID userId=UUID.randomUUID(), needId=UUID.randomUUID(), locationId=UUID.randomUUID();
        users.saveAndFlush(UserEntity.active(userId, "notification-test", Instant.now()));
        UUID unrelatedNeedId=UUID.randomUUID();
        UUID unrelatedEventId=outbox.append(new OutboxEventIntent("NEED_CREATED", "NEED_REQUEST", unrelatedNeedId, Map.of()));
        outboxEvents.flush();
        service.createFromOutbox(unrelatedEventId,userId,NotificationType.NEED_MATCH_AVAILABLE,"Other match","Other request.","NEED_REQUEST",unrelatedNeedId,Map.of());
        UUID eventId=outbox.append(new OutboxEventIntent("NEED_CREATED", "NEED_REQUEST", needId, Map.of()));
        outboxEvents.flush();
        Map<String,Object> payload=Map.of("needRequestId",needId.toString(),"merchantLocationId",locationId.toString());
        var first=service.createFromOutbox(eventId,userId,NotificationType.NEED_MATCH_AVAILABLE,"Matching need available","A nearby request may match your offer.","NEED_REQUEST",needId,payload);
        var retried=service.createFromOutbox(eventId,userId,NotificationType.NEED_MATCH_AVAILABLE,"Matching need available","A nearby request may match your offer.","NEED_REQUEST",needId,payload);
        assertThat(first.created()).isTrue(); assertThat(retried.created()).isFalse(); assertThat(retried.notificationId()).isEqualTo(first.notificationId());
        var stored=notifications.findById(first.notificationId()).orElseThrow();
        assertThat(stored.getPayload().toString()).doesNotContain("latitude", "longitude", "address", "geo");
        deliveries.flush();
        assertThat(jdbc.queryForObject("select count(*) from notification_deliveries where notification_id = ? and channel = 'IN_APP'", Long.class, first.notificationId())).isEqualTo(1L);
    }
}
