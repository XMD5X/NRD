package ru.support.adminpanel.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import ru.support.adminpanel.dto.LoginRequest;
import ru.support.adminpanel.entity.Role;
import ru.support.adminpanel.entity.User;
import ru.support.adminpanel.repository.LoginHistoryRepository;
import ru.support.adminpanel.repository.UserRepository;
import ru.support.adminpanel.security.JwtService;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class AuthServiceTest {
    private final UserRepository users = mock(UserRepository.class);
    private final LoginHistoryRepository history = mock(LoginHistoryRepository.class);
    private final PasswordEncoder passwords = mock(PasswordEncoder.class);
    private final JwtService jwt = mock(JwtService.class);
    private final DomainAuthentication domain = mock(DomainAuthentication.class);
    private final AuthService auth = new AuthService(users, history, passwords, jwt, domain);
    private final User user = new User();

    @BeforeEach
    void setUp() {
        user.setId(UUID.randomUUID());
        user.setRole(Role.BUSINESS_USER);
    }

    @Test
    void existingLocalAccountDoesNotContactActiveDirectory() {
        user.setLogin("local");
        user.setPasswordHash("hash");
        when(users.findByLogin("local")).thenReturn(Optional.of(user));
        when(passwords.matches("password", "hash")).thenReturn(true);

        assertEquals("local", auth.login(request("local", false), "127.0.0.1").getLogin());
        verifyNoInteractions(domain);
    }

    @Test
    void domainAccountUsesDirectoryPasswordAndKeepsApplicationRole() {
        String upn = "employee@corp.example.com";
        user.setLogin(upn);
        user.setDomainAccount(true);
        when(domain.canonicalLogin("employee")).thenReturn(upn);
        when(users.findByLogin(upn)).thenReturn(Optional.of(user));
        when(domain.authenticate(upn, "password")).thenReturn(true);

        assertEquals("BUSINESS_USER", auth.login(request("employee", true), "127.0.0.1").getRole());
        assertThrows(IllegalArgumentException.class, () -> auth.login(request(upn, false), "127.0.0.1"));
        verifyNoInteractions(passwords);
    }

    private static LoginRequest request(String login, boolean domainAccount) {
        LoginRequest request = new LoginRequest();
        request.setLogin(login);
        request.setPassword("password");
        request.setDomainAccount(domainAccount);
        return request;
    }
}
