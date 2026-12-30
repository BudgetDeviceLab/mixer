package com.codemixer.rest_api;

import org.springframework.http.HttpStatus;

// Ends a request with a message that is safe to show to the person using the site.

public class ApiException extends RuntimeException
{
    private final HttpStatus m_httpStatus;

    public ApiException(HttpStatus httpStatus, String message)
    {
        super(message);

        m_httpStatus = httpStatus;
    }

    public HttpStatus getHttpStatus()
    {
        return m_httpStatus;
    }
}
