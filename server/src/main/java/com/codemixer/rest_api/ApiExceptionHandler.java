package com.codemixer.rest_api;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class ApiExceptionHandler
{
    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ResponseBaseDTO> handleApiException(ApiException ex)
    {
        return new ResponseBaseDTO().buildResponse(ex.getHttpStatus(), ex.getMessage());
    }
}
