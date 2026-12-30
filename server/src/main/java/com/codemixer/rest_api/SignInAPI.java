package com.codemixer.rest_api;

import com.codemixer.accounts.SessionService;
import com.codemixer.accounts.SignInService;
import com.codemixer.db_model.Account;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

// Signs people in and out.  Registering is the same as signing in for the first time.
//
// Taking only JSON matters here and in AccountAPI: browsers won't send it for another site.

@RestController
@RequestMapping(path = "/web/signin", consumes = MediaType.APPLICATION_JSON_VALUE)
public class SignInAPI
{
    public record StartRequestDTO(String email)
    {
    }

    public record VerifyRequestDTO(String email, String code)
    {
    }

    private final SignInService m_signInService;
    private final SessionService m_sessionService;

    public SignInAPI(SignInService signInService, SessionService sessionService)
    {
        m_signInService = signInService;
        m_sessionService = sessionService;
    }

    @PostMapping("/start")
    public ResponseEntity<ResponseBaseDTO> startRequest(@RequestBody StartRequestDTO startRequest, HttpServletRequest request)
    {
        m_signInService.sendCode(startRequest.email(), request.getRemoteAddr());

        return new ResponseBaseDTO().buildResponseOK();
    }

    @PostMapping("/verify")
    public ResponseEntity<ResponseBaseDTO> verifyRequest(@RequestBody VerifyRequestDTO verifyRequest)
    {
        Account account = m_signInService.checkCode(verifyRequest.email(), verifyRequest.code())
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST,
                        "That code didn't work. Check it, or send yourself a new one."));

        return new ResponseBaseDTO().buildResponseOK(m_sessionService.startSession(account));
    }

    @PostMapping("/signout")
    public ResponseEntity<ResponseBaseDTO> signOutRequest(HttpServletRequest request)
    {
        return new ResponseBaseDTO().buildResponseOK(m_sessionService.endSession(request));
    }
}
