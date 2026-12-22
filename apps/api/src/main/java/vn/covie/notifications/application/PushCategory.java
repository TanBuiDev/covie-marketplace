package vn.covie.notifications.application;

import java.util.Map;
import vn.covie.notifications.model.NotificationType;

public enum PushCategory {
    NEW_ORDER, MESSAGE, QUOTE, ORDER_STATUS, APPOINTMENT;

    static PushCategory of(NotificationType type, Map<String,Object> data) {
        if (type == NotificationType.CHAT_MESSAGE) return MESSAGE;
        if (type == NotificationType.ORDER_NEW) return NEW_ORDER;
        if (type.name().startsWith("NEED_RESPONSE_")) return QUOTE;
        if (!type.name().startsWith("ORDER_")) return null;
        return data != null && Boolean.TRUE.equals(data.get("appointment")) ? APPOINTMENT : ORDER_STATUS;
    }
}
