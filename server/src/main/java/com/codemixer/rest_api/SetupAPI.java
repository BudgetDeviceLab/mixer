package com.codemixer.rest_api;

import com.codemixer.accounts.ComputerService;
import com.codemixer.git_server.SetupText;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

// Called by a command in the setup text, on a computer that isn't signed in yet.  The code is all
// it has, and the answer goes straight into git's password store.

@RestController
@RequestMapping("/web/setup")
public class SetupAPI
{
    private final ComputerService m_computerService;
    private final SetupText m_setupText;

    public SetupAPI(ComputerService computerService, SetupText setupText)
    {
        m_computerService = computerService;
        m_setupText = setupText;
    }

    @PostMapping(path = "/redeem", consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE)
    public ResponseEntity<String> redeemRequest(@RequestParam String code, @RequestParam(defaultValue = "") String computer)
    {
        String token = m_computerService.redeemSetupCode(code, computer)
                .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "That setup code has been used or is too old."));

        return ResponseEntity.ok().contentType(MediaType.TEXT_PLAIN).body(m_setupText.buildCredential(token));
    }
}
