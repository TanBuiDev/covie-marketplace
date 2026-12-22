package vn.covie.auth.api.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record EmailPasswordLoginRequest(
        @NotBlank @Email @Size(max = 320) String email,
        @NotBlank @Size(max = 200) String password,
        Boolean rememberMe) {

    public EmailPasswordLoginRequest(String email, String password) {
        this(email, password, null);
    }

    public boolean rememberMeEnabled() {
        return Boolean.TRUE.equals(rememberMe);
    }
}
