package com.codemixer;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableScheduling;

// Main entry point.  Serves the website, the REST APIs behind it and the customers' git repositories.

@SpringBootApplication
@ConfigurationPropertiesScan
@EnableScheduling
public class WebApplication
{
    public static void main(String[] args)
    {
        SpringApplication.run(WebApplication.class, args);
    }
}
