package com.codemixer.games;

/**
 * One game in the catalog.  The category and name match its directory in this repository and on
 * the customer's computer, so "family" and "snowball" is family/snowball.  Its git repository is
 * called by the name alone, so names have to be unique.
 *
 * @param isFree    Free accounts can get it too, though only paid ones can save changes online.
 */

public record GameInfo(String category, String name, String title, String description, boolean isFree)
{
}
