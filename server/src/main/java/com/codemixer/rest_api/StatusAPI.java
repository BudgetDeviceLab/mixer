package com.codemixer.rest_api;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

// Lets monitoring check that the server is up.

@RestController
@RequestMapping("/web")
public class StatusAPI
{
    @GetMapping("/status")
    public ResponseEntity<ResponseBaseDTO> statusRequest()
    {
        return new ResponseBaseDTO().buildResponseOK();
    }
}
