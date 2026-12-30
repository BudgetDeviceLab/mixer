package com.codemixer.rest_api;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;

// Base for all of our responses.  The code in the body always matches the HTTP status.

public class ResponseBaseDTO
{
    private int code;
    private String status;

    public int getCode()
    {
        return code;
    }

    public String getStatus()
    {
        return status;
    }

    public ResponseEntity<ResponseBaseDTO> buildResponseOK()
    {
        return buildResponse(HttpStatus.OK, "Success");
    }

    public ResponseEntity<ResponseBaseDTO> buildResponseOK(ResponseCookie cookie)
    {
        setResult(HttpStatus.OK, "Success");

        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cookie.toString()).body(this);
    }

    public ResponseEntity<ResponseBaseDTO> buildResponse(HttpStatus httpStatus, String statusText)
    {
        setResult(httpStatus, statusText);

        return ResponseEntity.status(httpStatus).body(this);
    }

    private void setResult(HttpStatus httpStatus, String statusText)
    {
        this.code = httpStatus.value();
        this.status = statusText;
    }
}
