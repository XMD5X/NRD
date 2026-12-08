package ru.support.adminpanel.dto;

import jakarta.validation.constraints.NotBlank;

public class LoginRequest {
    @NotBlank
    private String login;
    @NotBlank
    private String password;
    private boolean domainAccount;

    public String getLogin() { return login; }
    public void setLogin(String login) { this.login = login; }
    public boolean isDomainAccount() { return domainAccount; }
    public void setDomainAccount(boolean domainAccount) { this.domainAccount = domainAccount; }
    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }
}
