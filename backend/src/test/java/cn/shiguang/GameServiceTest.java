package cn.shiguang;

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
}
