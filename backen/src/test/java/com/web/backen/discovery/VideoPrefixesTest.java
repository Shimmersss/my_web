package com.web.backen.discovery;

import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;

class VideoPrefixesTest {
    @Test void onlyContiguousSameVersionDataCanBeReusedByItsOwner() throws Exception {
        var clock = new AtomicLong();
        var memory = new VideoPrefixes(clock::get);
        var output = new ByteArrayOutputStream();
        var play = memory.capture(1, "rev", 0, output);
        byte[] first = {0, 1, 2, 3};
        play.write(first);
        assertArrayEquals(first, output.toByteArray());
        assertNull(memory.read(2, "rev", 0, 4));
        assertNull(memory.read(1, "rev2", 0, 4));
        memory.capture(1, "rev", 8, output).write(new byte[]{8,9});
        assertArrayEquals(new byte[]{2,3}, memory.read(1, "rev", 2, 9));
        memory.capture(1, "rev", 2, output).write(new byte[]{2,3,4,5});
        assertArrayEquals(new byte[]{1,2,3,4,5}, memory.read(1, "rev", 1, 8));
        first[0] = 9;
        assertArrayEquals(new byte[]{0,1,2}, memory.read(1, "rev", 0, 3));
        clock.addAndGet(TimeUnit.SECONDS.toNanos(91));
        assertNull(memory.read(1, "rev", 0, 1));
    }

    @Test void memoryIsBoundedByTitleCountAndSizeWithoutTruncatingPlayback() throws Exception {
        var memory = new VideoPrefixes(System::nanoTime);
        for (int i = 0; i < 5; i++) memory.capture(i, "rev", 0, OutputStream.nullOutputStream()).write(0);
        assertNull(memory.read(0, "rev", 0, 1));
        var output = new ByteArrayOutputStream();
        byte[] large = new byte[VideoPrefixes.LIMIT + 1];
        Arrays.fill(large, (byte) 3);
        memory.capture(1, "new", 0, output).write(large);
        assertEquals(large.length, output.size());
        assertEquals(VideoPrefixes.LIMIT, memory.read(1, "new", 0, large.length).length);
        assertNull(memory.read(1,"new", VideoPrefixes.LIMIT, 1));
    }
}
