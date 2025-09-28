class WebSSHClient {
    constructor() {
        this.terminal = null;
        this.socket = null;
        this.connected = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 3;
        this.configs = this.loadConfigs();

        this.init();
    }

    init() {
        this.initTerminal();
        this.initEventListeners();
        this.updateTimestamp();
        setInterval(() => this.updateTimestamp(), 1000);
    }

    initTerminal() {
        // 初始化终端
        this.terminal = new Terminal({
            cursorBlink: true,
            theme: {
                background: '#1e1e1e',
                foreground: '#cccccc',
                cursor: '#ffffff',
                cursorAccent: '#1e1e1e',
                selection: '#264f78',
                black: '#000000',
                red: '#cd3131',
                green: '#0dbc79',
                yellow: '#e5e510',
                blue: '#2472c8',
                magenta: '#bc3fbc',
                cyan: '#11a8cd',
                white: '#e5e5e5',
                brightBlack: '#666666',
                brightRed: '#f14c4c',
                brightGreen: '#23d18b',
                brightYellow: '#f5f543',
                brightBlue: '#3b8eea',
                brightMagenta: '#d670d6',
                brightCyan: '#29b8db',
                brightWhite: '#ffffff'
            },
            fontSize: 14,
            fontFamily: '"Cascadia Code", "Courier New", monospace',
            letterSpacing: 0.5,
            lineHeight: 1.2,
            scrollback: 10000,
            allowTransparency: true,
            tabStopWidth: 8
        });

        // 加载插件
        this.fitAddon = new FitAddon();
        this.webLinksAddon = new WebLinksAddon();
        this.searchAddon = new SearchAddon();

        this.terminal.loadAddon(this.fitAddon);
        this.terminal.loadAddon(this.webLinksAddon);
        this.terminal.loadAddon(this.searchAddon);

        // 打开终端
        this.terminal.open(document.getElementById('terminal'));
        this.fitAddon.fit();

        // 显示欢迎信息
        this.showWelcomeMessage();

        // 处理终端输入
        this.terminal.onData(data => {
            if (this.connected && this.socket) {
                this.sendData({ type: 'command', command: data });
            }
        });

        // 处理终端大小变化
        this.terminal.onResize(({ cols, rows }) => {
            this.updateTerminalSize(cols, rows);
            if (this.connected && this.socket) {
                this.sendData({ type: 'resize', cols, rows });
            }
        });

        // 窗口大小变化时调整终端
        window.addEventListener('resize', () => {
            this.fitAddon.fit();
        });
    }

    initEventListeners() {
        // 连接按钮
        document.getElementById('connectBtn').addEventListener('click', () => {
            this.connect();
        });

        // 断开按钮
        document.getElementById('disconnectBtn').addEventListener('click', () => {
            this.disconnect();
        });

        // 配置面板切换
        document.getElementById('toggleConfig').addEventListener('click', () => {
            this.toggleConfigPanel();
        });

        // 全屏按钮
        document.getElementById('fullscreenBtn').addEventListener('click', () => {
            this.toggleFullscreen();
        });

        // 清屏按钮
        document.getElementById('clearBtn').addEventListener('click', () => {
            this.terminal.clear();
        });

        // 配置管理
        document.getElementById('saveConfigBtn').addEventListener('click', () => {
            this.showConfigModal();
        });

        document.getElementById('loadConfigBtn').addEventListener('click', () => {
            this.showConfigModal();
        });

        document.getElementById('saveNewConfig').addEventListener('click', () => {
            this.saveNewConfig();
        });

        // 模态框关闭
        document.querySelector('.close-btn').addEventListener('click', () => {
            this.hideConfigModal();
        });

        // 点击模态框外部关闭
        document.getElementById('configModal').addEventListener('click', (e) => {
            if (e.target.id === 'configModal') {
                this.hideConfigModal();
            }
        });

        // 回车键连接
        document.getElementById('password').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.connect();
            }
        });

        // 加载保存的配置
        this.loadSavedConfigs();
    }

    showWelcomeMessage() {
        const welcomeMessage = `
\x1B[1;32m
  _    _      _ _       _______ _______ _______ 
 | |  | |    | | |     |__   __|__   __|__   __|
 | |__| | ___| | | ___    | |     | |     | |   
 |  __  |/ _ \\ | |/ _ \\   | |     | |     | |   
 | |  | |  __/ | | (_) |  | |     | |     | |   
 |_|  |_|\\___|_|_|\\___/   |_|     |_|     |_|   
\x1B[0m

\x1B[1;36m欢迎使用 Web SSH 客户端 v1.0.0\x1B[0m

\x1B[1;33m使用说明:\x1B[0m
• 在顶部配置面板填写 SSH 连接信息
• 点击"连接"按钮建立 SSH 连接
• 支持保存/加载常用连接配置
• 使用 Ctrl+C 中断当前命令
• 使用 Ctrl+D 退出当前会话

\x1B[1;35m快捷键:\x1B[0m
• F11: 全屏模式
• Ctrl+L: 清屏
• Ctrl+Shift+F: 搜索文本

\x1B[1;32m准备就绪，请配置连接信息...\x1B[0m

`;
        this.terminal.write(welcomeMessage);
    }

    async connect() {
        const config = this.getConnectionConfig();

        if (!this.validateConfig(config)) {
            return;
        }

        this.showLoading(true);
        this.updateStatus('connecting', '连接中...');

        try {
            // 构建 WebSocket URL - 使用相对路径
            const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            const wsUrl = `${protocol}//${window.location.host}${window.location.pathname}webssh`;

            console.log('连接 WebSocket:', wsUrl);
            this.socket = new WebSocket(wsUrl);

            this.socket.onopen = () => {
                console.log('WebSocket 连接已建立');
                this.sendData({
                    type: 'connect',
                    ...config
                });
            };

            this.socket.onmessage = (event) => {
                this.handleSocketMessage(event);
            };

            this.socket.onclose = (event) => {
                console.log('WebSocket 连接关闭:', event);
                this.handleDisconnection();
            };

            this.socket.onerror = (error) => {
                console.error('WebSocket 错误:', error);
                this.showError('连接失败: ' + error.message);
                this.handleDisconnection();
            };

        } catch (error) {
            this.showError('连接失败: ' + error.message);
            this.handleDisconnection();
        }
    }

    handleSocketMessage(event) {
        try {
            const data = JSON.parse(event.data);

            switch (data.type) {
                case 'connected':
                    this.handleConnectionSuccess(data);
                    break;
                case 'output':
                    this.terminal.write(data.data);
                    break;
                case 'error':
                    this.showError(data.message);
                    this.handleDisconnection();
                    break;
                case 'disconnected':
                    this.handleDisconnection(data.message);
                    break;
                default:
                    console.warn('未知的消息类型:', data.type);
            }
        } catch (error) {
            // 如果不是 JSON，直接输出到终端
            this.terminal.write(event.data);
        }
    }

    handleConnectionSuccess(data) {
        this.connected = true;
        this.reconnectAttempts = 0;
        this.showLoading(false);
        this.updateStatus('connected', '已连接');
        this.updateConnectionInfo(data);

        this.terminal.write('\r\n\x1B[1;32m✓ SSH 连接已建立\x1B[0m\r\n');
        this.terminal.write('\x1B[1;36m开始终端会话...\x1B[0m\r\n\r\n');

        // 发送终端尺寸
        const dimensions = this.terminal;
        this.sendData({
            type: 'resize',
            cols: dimensions.cols,
            rows: dimensions.rows
        });

        // 焦点到终端
        this.terminal.focus();
    }

    handleDisconnection(message = '连接已断开') {
        this.connected = false;
        this.showLoading(false);

        if (this.socket) {
            this.socket.close();
            this.socket = null;
        }

        this.updateStatus('disconnected', message);
        this.updateConnectionInfo({});

        if (message) {
            this.terminal.write(`\r\n\x1B[1;31m✗ ${message}\x1B[0m\r\n`);
        }

        this.terminal.write('\x1B[1;33m按任意键重新连接或配置新的连接...\x1B[0m\r\n');
    }

    disconnect() {
        if (this.socket && this.connected) {
            this.sendData({ type: 'disconnect' });
        }
        this.handleDisconnection('手动断开连接');
    }

    sendData(data) {
        if (this.socket && this.socket.readyState === WebSocket.OPEN) {
            this.socket.send(JSON.stringify(data));
        }
    }

    getConnectionConfig() {
        return {
            host: document.getElementById('host').value.trim(),
            port: parseInt(document.getElementById('port').value) || 22,
            username: document.getElementById('username').value.trim(),
            password: document.getElementById('password').value,
            privateKey: document.getElementById('privateKey').value.trim() || null
        };
    }

    validateConfig(config) {
        if (!config.host) {
            this.showError('请输入主机地址');
            return false;
        }
        if (!config.username) {
            this.showError('请输入用户名');
            return false;
        }
        if (!config.password && !config.privateKey) {
            this.showError('请输入密码或私钥');
            return false;
        }
        if (config.port < 1 || config.port > 65535) {
            this.showError('端口号必须在 1-65535 之间');
            return false;
        }
        return true;
    }

    showError(message) {
        // 可以在终端显示错误，也可以使用 toast 通知
        this.terminal.write(`\r\n\x1B[1;31m错误: ${message}\x1B[0m\r\n`);

        // 简单的 toast 通知
        const toast = document.createElement('div');
        toast.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #e74c3c;
            color: white;
            padding: 12px 20px;
            border-radius: 6px;
            z-index: 10000;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        `;
        toast.textContent = message;
        document.body.appendChild(toast);

        setTimeout(() => {
            document.body.removeChild(toast);
        }, 5000);
    }

    showLoading(show) {
        const overlay = document.getElementById('loadingOverlay');
        overlay.style.display = show ? 'flex' : 'none';
    }

    updateStatus(status, message) {
        const statusElement = document.getElementById('status');
        statusElement.className = `status ${status}`;
        statusElement.innerHTML = `<span class="status-dot"></span> ${message}`;
    }

    updateConnectionInfo(info) {
        const infoElement = document.getElementById('connectionInfo');
        if (this.connected && info.host) {
            infoElement.textContent = `${info.username}@${info.host}:${info.port}`;
        } else {
            infoElement.textContent = '未连接';
        }
    }

    updateTerminalSize(cols, rows) {
        document.getElementById('terminalSize').textContent = `${cols}x${rows}`;
    }

    updateTimestamp() {
        document.getElementById('timestamp').textContent =
            new Date().toLocaleString('zh-CN');
    }

    toggleConfigPanel() {
        const content = document.getElementById('configContent');
        const toggleBtn = document.getElementById('toggleConfig');

        if (content.style.display === 'none') {
            content.style.display = 'block';
            toggleBtn.querySelector('.icon').textContent = '▼';
        } else {
            content.style.display = 'none';
            toggleBtn.querySelector('.icon').textContent = '▶';
        }
    }

    toggleFullscreen() {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(err => {
                console.error('全屏请求失败:', err);
            });
        } else {
            document.exitFullscreen();
        }
    }

    // 配置管理功能
    loadConfigs() {
        const saved = localStorage.getItem('ssh-configs');
        return saved ? JSON.parse(saved) : {};
    }

    saveConfigs() {
        localStorage.setItem('ssh-configs', JSON.stringify(this.configs));
    }

    saveNewConfig() {
        const name = document.getElementById('configName').value.trim();
        if (!name) {
            alert('请输入配置名称');
            return;
        }

        const config = this.getConnectionConfig();
        this.configs[name] = config;
        this.saveConfigs();
        this.loadSavedConfigs();

        document.getElementById('configName').value = '';
        this.showError(`配置 "${name}" 已保存`);
    }

    loadSavedConfigs() {
        const list = document.getElementById('configList');
        list.innerHTML = '';

        if (Object.keys(this.configs).length === 0) {
            list.innerHTML = '<div class="config-item">暂无保存的配置</div>';
            return;
        }

        for (const [name, config] of Object.entries(this.configs)) {
            const item = document.createElement('div');
            item.className = 'config-item';
            item.innerHTML = `
                <strong>${name}</strong>
                <div style="font-size: 12px; color: #666;">
                    ${config.username}@${config.host}:${config.port}
                </div>
            `;

            item.addEventListener('click', () => {
                this.loadConfig(name, config);
                this.hideConfigModal();
            });

            // 右键删除
            item.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                if (confirm(`确定要删除配置 "${name}" 吗？`)) {
                    delete this.configs[name];
                    this.saveConfigs();
                    this.loadSavedConfigs();
                }
            });

            list.appendChild(item);
        }
    }

    loadConfig(name, config) {
        document.getElementById('host').value = config.host;
        document.getElementById('port').value = config.port;
        document.getElementById('username').value = config.username;
        document.getElementById('password').value = config.password || '';
        document.getElementById('privateKey').value = config.privateKey || '';

        this.showError(`已加载配置: ${name}`);
    }

    showConfigModal() {
        document.getElementById('configModal').style.display = 'block';
        this.loadSavedConfigs();
    }

    hideConfigModal() {
        document.getElementById('configModal').style.display = 'none';
    }

    // 键盘快捷键
    initKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            // Ctrl+L: 清屏
            if (e.ctrlKey && e.key === 'l') {
                e.preventDefault();
                this.terminal.clear();
            }

            // Ctrl+Shift+F: 搜索
            if (e.ctrlKey && e.shiftKey && e.key === 'F') {
                e.preventDefault();
                this.showSearch();
            }

            // F11: 全屏
            if (e.key === 'F11') {
                e.preventDefault();
                this.toggleFullscreen();
            }
        });
    }

    showSearch() {
        const searchTerm = prompt('搜索文本:');
        if (searchTerm) {
            this.searchAddon.findNext(searchTerm);
        }
    }
}

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', () => {
    window.sshClient = new WebSSHClient();
});

// 处理页面关闭
window.addEventListener('beforeunload', () => {
    if (window.sshClient && window.sshClient.connected) {
        window.sshClient.disconnect();
    }
});