package com.codemixer.games;

import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;

// The list of games we offer.  Add a game here once it has been published (see tools/publish.mjs).

@Component
public class GameCatalog
{
    private static final List<GameInfo>         GAMES = List.of(
            new GameInfo("family", "snowball", "Snowball Fight",
                    "A first-person snowball fight. The TV shows the whole village and every phone is a player.",
                    true));

    public List<GameInfo> getGames()
    {
        return GAMES;
    }

    public Optional<GameInfo> findGame(String name)
    {
        return GAMES.stream().filter(game -> game.name().equals(name)).findFirst();
    }
}
