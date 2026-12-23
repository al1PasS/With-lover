package cn.shiguang;

import java.util.ArrayList;
import java.util.List;

import static cn.shiguang.GameService.*;

final class PlayingCards {
    // Each suit runs from ace to king. Never send the remaining deck to a player.
    static final String DECK = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

    static Turn replay(String game, String deck, String log) {
        var moves = log.chars().map(c -> c - '0').boxed().toList();
        var cards = deck.chars().map(DECK::indexOf).boxed().iterator();
        int score = 0;
        if (game.equals("highlow")) {
            if (moves.size() > 11) throw conflict();
            var faces = new ArrayList<Integer>();
            for (int move : moves) {
                int next = cards.next();
                if (faces.isEmpty()) {
                    if (move != 0) throw invalid();
                } else {
                    if (move != 1 && move != 2) throw invalid();
                    int gap = next % 13 - faces.getLast() % 13;
                    if (gap == 0) score += 5;
                    else if ((gap > 0) == (move == 2)) score += 10;
                }
                faces.add(next);
            }
            return new Turn(moves, faces, moves.size() == 11 ? score : null);
        }

        // 0 deals, 1 hits, 2 stands. Finish the hand on 21, bust, or a natural.
        var hands = new ArrayList<Hand>();
        List<Integer> player = new ArrayList<>(), dealer = new ArrayList<>();
        boolean active = false;
        for (int move : moves) {
            if (hands.size() == 3) throw conflict();
            if (!active) {
                if (move != 0) throw invalid();
                player = new ArrayList<>(List.of(cards.next(), cards.next()));
                dealer = new ArrayList<>(List.of(cards.next(), cards.next()));
                active = true;
            } else if (move == 1) {
                player.add(cards.next());
            } else if (move != 2) throw invalid();

            int mine = value(player);
            if (move != 2 && mine < 21 && value(dealer) != 21) continue;
            if (mine <= 21) {
                while (value(dealer) < 17) dealer.add(cards.next());
            }
            int theirs = value(dealer);
            int points = mine > 21 ? 0 : theirs > 21 || mine > theirs ? 40 : mine == theirs ? 20 : 0;
            hands.add(new Hand(player, dealer, points));
            score += points;
            active = false;
        }
        if (active) hands.add(new Hand(player, List.of(dealer.getFirst()), null));
        return new Turn(moves, List.of(), !active && hands.size() == 3 ? score : null, hands);
    }

    static int value(List<Integer> hand) {
        int total = 0;
        boolean ace = false;
        for (int card : hand) {
            int rank = card % 13 + 1;
            total += Math.min(rank, 10);
            if (rank == 1) ace = true;
        }
        return ace && total <= 11 ? total + 10 : total;
    }
}
