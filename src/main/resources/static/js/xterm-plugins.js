// xterm.js 插件初始化
// 这个文件确保插件正确加载

// 如果 CDN 加载失败，可以在这里定义备用方案
if (typeof Terminal === 'undefined') {
    console.error('xterm.js 加载失败，请检查网络连接');
}

if (typeof FitAddon === 'undefined') {
    console.error('xterm-addon-fit 加载失败');
}

if (typeof WebLinksAddon === 'undefined') {
    console.error('xterm-addon-web-links 加载失败');
}

if (typeof SearchAddon === 'undefined') {
    console.error('xterm-addon-search 加载失败');
}