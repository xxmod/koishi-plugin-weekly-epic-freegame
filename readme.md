# koishi-plugin-weekly-epic-freegame

> 通过Github 60sAPI获取每周免费游戏，本项目大部分代码使用ai生成

![npm](https://img.shields.io/npm/v/koishi-plugin-weekly-epic-freegame?style=flat-square) ![https://github.com/xxmod/koishi-plugin-weekly-epic-freegame](https://img.shields.io/github/last-commit/xxmod/koishi-plugin-weekly-epic-freegame)

配置好60sapi的地址，推送时间的crontab格式与推送q群号即可实现自动推送周免游戏。群号配置支持列表，可同时推送多个QQ群。

需要koishi-plugin-puppeteer与koishi-plugin-cron依赖


#### 更新日志
1.2.2 将一键领取提示文案与领取链接拆分为两条独立消息发送

1.2.1 新增内置纯数字短链服务（支持开关、监听端口与对外基础地址配置）

1.2.0 新增可选开关 sendClaimLink，支持在推送图片后发送 Epic 一键领取链接

1.1.0 将现在免费游戏与即将免费游戏合并为单张图片展示

1.0.5 更新了限免时间的显示

1.0.3 更新readme

1.0.2 修复无论周免是否更新都会推送的bug

1.0.1 将初始版本可用化

1.0.0 初始版本
