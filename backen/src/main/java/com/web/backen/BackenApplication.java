package com.web.backen;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.io.IOException;

@SpringBootApplication
@EnableScheduling
public class BackenApplication {

    public static void main(String[] args) {
        SpringApplication.run(BackenApplication.class, args);
        // The local launcher owns this pipe. EOF also runs the Spring/H2 shutdown
        // hooks if its console is closed on Windows, where SIGTERM is abrupt.
        if (Boolean.getBoolean("shimmer.preview.parentPipe")) {
            Thread monitor = new Thread(BackenApplication::awaitLauncher, "preview-parent");
            monitor.setDaemon(true);
            monitor.start();
        }
    }

    private static void awaitLauncher() {
        try {
            while (System.in.read() != -1) {
                // Only EOF has meaning. No control commands or credentials.
            }
        } catch (IOException disconnected) {
            // The launcher has gone away.
        }
        System.exit(0);
    }
}
