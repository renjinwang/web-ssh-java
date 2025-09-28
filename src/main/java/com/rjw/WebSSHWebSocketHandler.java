package com.rjw;

import com.alibaba.fastjson.JSON;
import com.alibaba.fastjson.JSONObject;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class WebSSHWebSocketHandler extends TextWebSocketHandler {

    private static final Map<String, SSHService> SSH_SESSIONS = new ConcurrentHashMap<>();

    @Override
    public void afterConnectionEstablished(WebSocketSession webSocketSession) {
        // 连接建立时调用
        System.out.println("WebSocket 连接建立: " + webSocketSession.getId());
    }

    @Override
    protected void handleTextMessage(WebSocketSession webSocketSession, TextMessage message) throws Exception {
        String payload = message.getPayload();
        JSONObject jsonObject = JSON.parseObject(payload);

        String type = jsonObject.getString("type");
        String sessionId = webSocketSession.getId();

        switch (type) {
            case "connect":
                handleConnect(webSocketSession, jsonObject, sessionId);
                break;
            case "command":
                handleCommand(sessionId, jsonObject);
                break;
            case "resize":
                handleResize(sessionId, jsonObject);
                break;
            case "disconnect":
                handleDisconnect(sessionId);
                break;
        }
    }

    private void handleConnect(WebSocketSession webSocketSession, JSONObject jsonObject, String sessionId) {
        try {
            String host = jsonObject.getString("host");
            int port = jsonObject.getIntValue("port");
            String username = jsonObject.getString("username");
            String password = jsonObject.getString("password");

            SSHService sshService = new SSHService();
            sshService.connect(host, port, username, password, webSocketSession);

            SSH_SESSIONS.put(sessionId, sshService);

            // 发送连接成功消息
            webSocketSession.sendMessage(new TextMessage("{\"type\": \"connected\", \"message\": \"SSH连接成功\"}"));
        } catch (Exception e) {
            try {
                webSocketSession.sendMessage(new TextMessage("{\"type\": \"error\", \"message\": \"连接失败: " + e.getMessage() + "\"}"));
            } catch (IOException ex) {
                ex.printStackTrace();
            }
        }
    }

    private void handleCommand(String sessionId, JSONObject jsonObject) {
        SSHService sshService = SSH_SESSIONS.get(sessionId);
        if (sshService != null) {
            String command = jsonObject.getString("command");
            sshService.executeCommand(command);
        }
    }

    private void handleResize(String sessionId, JSONObject jsonObject) {
        SSHService sshService = SSH_SESSIONS.get(sessionId);
        if (sshService != null) {
            int cols = jsonObject.getIntValue("cols");
            int rows = jsonObject.getIntValue("rows");
            sshService.resizeTerminal(cols, rows);
        }
    }

    private void handleDisconnect(String sessionId) {
        SSHService sshService = SSH_SESSIONS.get(sessionId);
        if (sshService != null) {
            sshService.disconnect();
            SSH_SESSIONS.remove(sessionId);
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        handleDisconnect(session.getId());
        System.out.println("WebSocket 连接关闭: " + session.getId());
    }
}