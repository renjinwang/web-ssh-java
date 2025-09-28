package com.rjw;

import com.jcraft.jsch.ChannelShell;
import com.jcraft.jsch.JSch;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Properties;

@Component
public class SSHService {

    private com.jcraft.jsch.Session jschSession;
    private ChannelShell channel;
    private InputStream inputStream;
    private OutputStream outputStream;
    private WebSocketSession webSocketSession;

    public void connect(String host, int port, String username, String password,
                        WebSocketSession webSocketSession) throws Exception {
        this.webSocketSession = webSocketSession;

        JSch jsch = new JSch();
        jschSession = jsch.getSession(username, host, port);
        jschSession.setPassword(password);

        // 配置SSH连接
        Properties config = new Properties();
        config.put("StrictHostKeyChecking", "no");
        jschSession.setConfig(config);

        jschSession.connect(30000); // 30秒超时

        // 创建shell通道
        channel = (ChannelShell) jschSession.openChannel("shell");
        channel.setPtyType("xterm");

        // 设置终端大小
        channel.setPtySize(80, 24, 640, 480);

        // 获取输入输出流
        inputStream = channel.getInputStream();
        outputStream = channel.getOutputStream();

        // 连接通道
        channel.connect(3000);

        // 启动线程读取SSH输出
        startOutputReader();
    }

    private void startOutputReader() {
        Thread thread = new Thread(() -> {
            try {
                byte[] buffer = new byte[1024];
                int i;
                while ((i = inputStream.read(buffer)) != -1) {
                    String data = new String(buffer, 0, i);
                    if (webSocketSession.isOpen()) {
                        webSocketSession.sendMessage(new TextMessage(data));
                    }
                }
            } catch (Exception e) {
                e.printStackTrace();
            }
        });
        thread.setDaemon(true);
        thread.start();
    }

    public void executeCommand(String command) {
        try {
            if (outputStream != null) {
                outputStream.write(command.getBytes());
                outputStream.flush();
            }
        } catch (IOException e) {
            e.printStackTrace();
        }
    }

    public void resizeTerminal(int cols, int rows) {
        if (channel != null) {
            channel.setPtySize(cols, rows, 640, 480);
        }
    }

    public void disconnect() {
        try {
            if (channel != null) {
                channel.disconnect();
            }
            if (jschSession != null) {
                jschSession.disconnect();
            }
            if (inputStream != null) {
                inputStream.close();
            }
            if (outputStream != null) {
                outputStream.close();
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }
}