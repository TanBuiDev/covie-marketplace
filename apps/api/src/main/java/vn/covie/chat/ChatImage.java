package vn.covie.chat;

import vn.covie.media.application.BoundedPrivateJpeg;

final class ChatImage {
    private ChatImage() {}
    static byte[] clean(String encoded) { return BoundedPrivateJpeg.clean(encoded, 1_048_576); }
}
