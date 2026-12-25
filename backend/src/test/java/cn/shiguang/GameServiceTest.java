package cn.shiguang;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;

class GameServiceTest {
    @Test void memoryMatchesAndLimit() {
        String deck = "0011223344556677";
        assertEquals(100, GameService.replay("memory",deck,"0123456789abcdef").score());
        assertEquals(98, GameService.replay("memory",deck,"020123456789abcdef").score());
        assertEquals(0, GameService.replay("memory",deck,"02".repeat(18)).score());
        assertNull(GameService.replay("memory",deck,"01").score());
        for (String bad : new String[]{"00","010","02".repeat(18)+"0"})
            assertThrows(ResponseStatusException.class, () -> GameService.replay("memory",deck,bad));
    }

    @Test void limitedHandsAndPoints() {
        assertEquals(120, GameService.replay("duel","001122","112200").score());
        assertEquals(60, GameService.replay("duel","001122","001122").score());
        assertEquals(0, GameService.replay("duel","001122","220011").score());
        for (String bad : new String[]{"000","3","0011220"})
            assertThrows(ResponseStatusException.class, () -> GameService.replay("duel","001122",bad));
    }

    @Test void highLowUsesRankNotSuitAndStopsAfterTenGuesses() {
        String deck = "ANBCDEFGHIJ";
        assertEquals(List.of(0, 13), GameService.replay("highlow", deck, "01").faces());
        assertEquals(95, GameService.replay("highlow", deck, "01" + "2".repeat(9)).score());
        for (String bad : new String[]{"1","00","03","0"+"1".repeat(11)})
            assertThrows(ResponseStatusException.class, () -> GameService.replay("highlow",deck,bad));
    }

    @Test void blackjackHidesHoleCardAndResolvesThreeHands() {
        assertEquals(21, PlayingCards.value(List.of(0,13,8)));
        assertEquals(12, PlayingCards.value(List.of(0,13,10)));
        String deck = "JIHGK" + "ANVWT" + "LCDME";
        var start = GameService.replay("blackjack", deck, "0");
        assertEquals(List.of(7), start.hands().getFirst().dealer());
        assertNull(start.hands().getFirst().points());
        var bust = GameService.replay("blackjack", deck, "01");
        assertEquals(0, bust.hands().getFirst().points());
        assertEquals(List.of(7,6), bust.hands().getFirst().dealer());
        assertNull(bust.score());
        for (String bad : new String[]{"2","00","011","03"})
            assertThrows(ResponseStatusException.class, () -> GameService.replay("blackjack",deck,bad));
        // 20 beats 18, 19 ties 19, 21 beats 17.
        var finalTurn = GameService.replay("blackjack", "JKZH" + "IXLV" + "AMGY", "02020");
        assertEquals(3, finalTurn.hands().size());
        assertEquals(100, finalTurn.score());
    }

    @Test void campRequiresValidCostsAndCompleteNights() {
        var id = new UUID(0, 0x1234);
        String won = "0248205810281008061823280078";
        String lost = "22282228";
        assertEquals(120, ActionReplay.score("camp", id, won));
        assertEquals(120, ActionReplay.score("camp", new UUID(0, 12), "0028402850183018026800182278"));
        assertEquals(10, ActionReplay.score("camp", id, lost));
        for (String invalid : new String[]{"8", "0000", "2228", "9998", "3008", "4008", "02480248", lost + "0", won + "8"})
            assertThrows(ResponseStatusException.class, () -> ActionReplay.score("camp", id, invalid));
    }

    @Test void actionGamesRequireExactTerminalStep() {
        var id = new UUID(0,0x1234);
        assertEquals(10, ActionReplay.score("snake",id,"0".repeat(10)));
        assertEquals(0, ActionReplay.score("snake",id,"3".repeat(8)));
        assertEquals(8, ActionReplay.score("space",id,"0".repeat(211)));
        for (String log : new String[]{"2", "0".repeat(9), "0".repeat(11)})
            assertThrows(ResponseStatusException.class, () -> ActionReplay.score("snake",id,log));
        for (String log : new String[]{"3","0".repeat(210),"0".repeat(212)})
            assertThrows(ResponseStatusException.class, () -> ActionReplay.score("space",id,log));
    }
}
