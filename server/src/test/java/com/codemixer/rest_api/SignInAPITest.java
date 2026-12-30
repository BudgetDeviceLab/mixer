package com.codemixer.rest_api;

import com.codemixer.TestEmailConfig;
import com.codemixer.accounts.SignInService;
import com.codemixer.db_model.SignInCode;
import com.codemixer.db_model.SignInCodeRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestEmailConfig.class)
class SignInAPITest
{
    @Autowired
    private MockMvc m_mockMvc;

    @Autowired
    private SignInCodeRepository m_codes;

    @BeforeEach
    void forgetEarlierCodes()
    {
        m_codes.deleteAll();
    }

    @Test
    void registersThenSignsInToTheSameAccount() throws Exception
    {
        String first = getAccountAddress(signIn("new@example.com"));

        // Case and spaces around it don't make it a different address.
        start("  New@Example.com ").andExpect(status().isOk());
        Cookie cookie = verify("NEW@example.com", codeFor("new@example.com")).andExpect(status().isOk())
                .andReturn().getResponse().getCookie("session");

        assertEquals(first, getAccountAddress(cookie));
        assertTrue(cookie.isHttpOnly());
        assertEquals("Lax", cookie.getAttribute("SameSite"));
    }

    @Test
    void similarLookingAddressesAreDifferentAccounts() throws Exception
    {
        assertNotEquals(getAccountAddress(signIn("zoe@example.com")), getAccountAddress(signIn("zo\u00eb@example.com")));
    }

    @Test
    void codesWorkOnce() throws Exception
    {
        start("once@example.com");
        String code = codeFor("once@example.com");

        verify("once@example.com", code).andExpect(status().isOk());
        verify("once@example.com", code).andExpect(status().isBadRequest());
    }

    @Test
    void onlyTheNewestCodeWorks() throws Exception
    {
        start("newest@example.com");
        String oldCode = codeFor("newest@example.com");
        String newCode = oldCode;

        while (newCode.equals(oldCode))
        {
            start("newest@example.com").andExpect(status().isOk());
            newCode = codeFor("newest@example.com");
        }

        verify("newest@example.com", oldCode).andExpect(status().isBadRequest());
        verify("newest@example.com", newCode).andExpect(status().isOk());
    }

    @Test
    void guessingStopsAfterFiveTries() throws Exception
    {
        start("guess@example.com");
        String code = codeFor("guess@example.com");
        String wrongCode = code.equals("000000") ? "000001" : "000000";

        for (int i = 0; i < SignInService.MAX_ATTEMPTS; i++)
        {
            verify("guess@example.com", wrongCode).andExpect(status().isBadRequest());
        }

        verify("guess@example.com", code).andExpect(status().isBadRequest());
    }

    @Test
    void codesExpire() throws Exception
    {
        start("late@example.com");

        SignInCode code = m_codes.findAll().getFirst();
        code.setExpiresAt(Instant.now().minusSeconds(1));
        m_codes.save(code);

        verify("late@example.com", codeFor("late@example.com")).andExpect(status().isBadRequest());
    }

    @Test
    void codesAreNotStored() throws Exception
    {
        start("stored@example.com");

        assertNotEquals(codeFor("stored@example.com"), m_codes.findAll().getFirst().getCodeHash());
        assertEquals(64, m_codes.findAll().getFirst().getCodeHash().length());
    }

    @Test
    void askingForManyCodesIsRefused() throws Exception
    {
        for (int i = 0; i < SignInService.MAX_CODES_PER_EMAIL; i++)
        {
            start("many@example.com").andExpect(status().isOk());
        }

        start("many@example.com").andExpect(status().isTooManyRequests());
        start("someone-else@example.com").andExpect(status().isOk());
    }

    @Test
    void anAddressHasToLookLikeOne() throws Exception
    {
        for (String email : new String[] { "", "nobody", "a@b", "a b@example.com", "x".repeat(250) + "@example.com" })
        {
            start(email).andExpect(status().isBadRequest());
        }
    }

    @Test
    void signingOutEndsTheSession() throws Exception
    {
        Cookie cookie = signIn("out@example.com");

        m_mockMvc.perform(post("/web/signin/signout").cookie(cookie).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk())
                .andExpect(cookie().maxAge("session", 0));

        m_mockMvc.perform(get("/web/account").cookie(cookie)).andExpect(status().isUnauthorized());
    }

    // Other websites can make a browser send a form, but not JSON.
    @Test
    void formsFromOtherSitesAreRefused() throws Exception
    {
        Cookie cookie = signIn("forms@example.com");

        m_mockMvc.perform(post("/web/account/test_upgrade").cookie(cookie)
                        .contentType(MediaType.TEXT_PLAIN).content("{\"is_paid\":true}"))
                .andExpect(status().isUnsupportedMediaType());
    }

    private ResultActions start(String email) throws Exception
    {
        return m_mockMvc.perform(post("/web/signin/start").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\"}"));
    }

    private ResultActions verify(String email, String code) throws Exception
    {
        return m_mockMvc.perform(post("/web/signin/verify").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"code\":\"" + code + "\"}"));
    }

    private Cookie signIn(String email) throws Exception
    {
        start(email).andExpect(status().isOk());

        return verify(email, codeFor(email)).andExpect(status().isOk()).andReturn().getResponse().getCookie("session");
    }

    private String codeFor(String email)
    {
        return TestEmailConfig.LAST_CODES.get(email);
    }

    private String getAccountAddress(Cookie cookie) throws Exception
    {
        String body = m_mockMvc.perform(get("/web/account").cookie(cookie)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        return body.replaceAll(".*\"address\":\"([a-z-]+)\".*", "$1");
    }
}
