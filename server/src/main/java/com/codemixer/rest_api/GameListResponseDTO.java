package com.codemixer.rest_api;

import com.codemixer.games.GameInfo;

import java.util.List;

public class GameListResponseDTO extends ResponseBaseDTO
{
    private final List<GameInfo> games;

    public GameListResponseDTO(List<GameInfo> games)
    {
        this.games = games;
    }

    public List<GameInfo> getGames()
    {
        return games;
    }
}
