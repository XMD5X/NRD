package ru.support.adminpanel.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import ru.support.adminpanel.entity.SystemSetting;
import ru.support.adminpanel.repository.SystemSettingRepository;

import javax.naming.AuthenticationException;
import javax.naming.Context;
import javax.naming.NamingException;
import javax.naming.directory.InitialDirContext;
import java.net.URI;
import java.util.Hashtable;
import java.util.Locale;
import java.util.regex.Pattern;

@Service
public class DomainAuthentication {
    private static final String DOMAIN_KEY = "ad_domain";
    private static final Pattern DOMAIN = Pattern.compile(
            "(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?");
    private static final Pattern USERNAME = Pattern.compile("[a-z0-9_.+’'-]{1,128}");

    private final SystemSettingRepository settings;
    private final String url;

    public DomainAuthentication(SystemSettingRepository settings, @Value("${APP_AD_LDAPS_URL:}") String url) {
        this.settings = settings;
        this.url = validateUrl(url.strip());
    }

    public record Settings(String domain, boolean serverConfigured) {}

    public Settings settings() {
        return new Settings(settings.findById(DOMAIN_KEY).map(SystemSetting::getValue).orElse(""), !url.isEmpty());
    }

    public Settings setDomain(String value) {
        String domain = value == null ? "" : value.strip().toLowerCase(Locale.ROOT);
        if (!domain.isEmpty() && (domain.length() > 125 || !DOMAIN.matcher(domain).matches())) {
            throw new IllegalArgumentException("Укажите DNS-имя домена Active Directory");
        }
        settings.save(new SystemSetting(DOMAIN_KEY, domain));
        return new Settings(domain, !url.isEmpty());
    }

    public String canonicalLogin(String input) {
        String domain = settings().domain();
        if (domain.isEmpty()) {
            return null;
        }
        String login = input.strip().toLowerCase(Locale.ROOT);
        int separator = login.indexOf('@');
        if (separator >= 0 && !login.substring(separator + 1).equals(domain)) {
            return null;
        }
        String username = separator >= 0 ? login.substring(0, separator) : login;
        return USERNAME.matcher(username).matches() ? username + "@" + domain : null;
    }

    public boolean authenticate(String login, String password) {
        if (url.isEmpty()) {
            throw new IllegalStateException("Доменный вход пока не настроен");
        }
        Hashtable<String, String> environment = new Hashtable<>();
        environment.put(Context.INITIAL_CONTEXT_FACTORY, "com.sun.jndi.ldap.LdapCtxFactory");
        environment.put(Context.PROVIDER_URL, url);
        environment.put(Context.SECURITY_AUTHENTICATION, "simple");
        environment.put(Context.SECURITY_PRINCIPAL, login);
        environment.put(Context.SECURITY_CREDENTIALS, password);
        environment.put(Context.REFERRAL, "throw");
        environment.put("com.sun.jndi.ldap.connect.timeout", "3000");
        environment.put("com.sun.jndi.ldap.read.timeout", "3000");
        try {
            new InitialDirContext(environment).close();
            return true;
        } catch (AuthenticationException exception) {
            return false;
        } catch (NamingException exception) {
            throw new IllegalStateException("Сервер Active Directory недоступен");
        }
    }

    private static String validateUrl(String value) {
        if (value.isEmpty()) {
            return value;
        }
        URI uri = URI.create(value);
        if (!"ldaps".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null
                || uri.getUserInfo() != null || uri.getQuery() != null || uri.getFragment() != null
                || (!uri.getPath().isEmpty() && !"/".equals(uri.getPath()))) {
            throw new IllegalArgumentException("APP_AD_LDAPS_URL должен содержать один адрес ldaps://хост:порт");
        }
        return value;
    }
}
