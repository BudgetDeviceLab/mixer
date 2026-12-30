package com.codemixer.rest_api;

public class SetupTextResponseDTO extends ResponseBaseDTO
{
    private final String setupText;

    public SetupTextResponseDTO(String setupText)
    {
        this.setupText = setupText;
    }

    public String getSetupText()
    {
        return setupText;
    }
}
