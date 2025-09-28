package com.rjw;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class WebSSHController {

    /**
     * 主页面
     */
    @GetMapping("/")
    public String index() {
        return "index";
    }

    /**
     * SSH 客户端页面
     */
    @GetMapping("/ssh")
    public String sshClient() {
        return "index";
    }

    /**
     * 提供静态资源
     */
    @GetMapping(value = "/{path:^(?!api|webssh).*$}")
    public String forward() {
        return "forward:/index.html";
    }
}