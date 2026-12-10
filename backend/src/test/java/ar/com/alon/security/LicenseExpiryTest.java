package ar.com.alon.security;

import static org.assertj.core.api.Assertions.*;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.*;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.test.util.ReflectionTestUtils;

class LicenseExpiryTest {
    private final Clock clock = Clock.fixed(Instant.parse("2026-11-04T15:00:00Z"), ZoneOffset.UTC);
    private final AccessSecurityService service =
            new AccessSecurityService(null, null, null, null, clock, null, false, false);

    private Map<String, Object> license(String role) {
        return service.license(Map.of("comercio_id", 1L, "rol", role));
    }

    @Test
    void localAccountsOperateWithoutLegacyLicense() {
        assertThat(license("PERSONALIZADO"))
                .containsEntry("active", true)
                .containsEntry("managed", false)
                .containsEntry("expiringSoon", false);
    }

    @Test
    void onlyTrialBusinessesWarnAndExpire(@TempDir Path folder) throws Exception {
        Path state = folder.resolve("service-state");
        Path deadline = folder.resolve("service-trial-until");
        ReflectionTestUtils.setField(service, "serviceStateFile", state.toString());
        Files.writeString(state, "PRUEBA");
        Files.writeString(deadline, "2026-11-05T00:00:00");
        assertThat(license("PERSONALIZADO"))
                .containsEntry("active", true)
                .containsEntry("expiringSoon", true);
        assertThat(license("SUPER")).containsEntry("managed", false);
        Files.writeString(deadline, "2026-11-04T00:00:00");
        assertThat(license("PERSONALIZADO"))
                .containsEntry("active", false)
                .containsEntry("expiringSoon", false);
        Files.writeString(state, "ACTIVO");
        assertThat(license("PERSONALIZADO"))
                .containsEntry("active", true)
                .containsEntry("managed", false);
    }
}
