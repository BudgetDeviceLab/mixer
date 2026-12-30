package com.codemixer.rest_api;

import com.codemixer.games.GameCatalog;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

// The public list of games.

@RestController
@RequestMapping("/web/games")
public class GameAPI
{
    private final GameCatalog m_gameCatalog;

    public GameAPI(GameCatalog gameCatalog)
    {
        m_gameCatalog = gameCatalog;
    }

    @GetMapping
    public ResponseEntity<ResponseBaseDTO> listRequest()
    {
        return new GameListResponseDTO(m_gameCatalog.getGames()).buildResponseOK();
    }
}
