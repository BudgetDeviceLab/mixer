package com.codemixer.rest_api;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class GameAPITest
{
    @Autowired
    private MockMvc m_mockMvc;

    @Test
    void listsSnowball() throws Exception
    {
        m_mockMvc.perform(get("/web/games"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.games[0].category").value("family"))
                .andExpect(jsonPath("$.games[0].name").value("snowball"))
                .andExpect(jsonPath("$.games[0].is_free").value(true));
    }

    @Test
    void statusAndWebsiteAreServed() throws Exception
    {
        m_mockMvc.perform(get("/web/status")).andExpect(status().isOk());
        m_mockMvc.perform(get("/")).andExpect(status().isOk()).andExpect(forwardedUrl("index.html"));

        for (String page : new String[] { "/index.html", "/signin.html", "/account.html" })
        {
            m_mockMvc.perform(get(page))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Content-Security-Policy", "frame-ancestors 'none'"));
        }
    }
}
