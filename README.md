# Antumi Pixel Office

AI 像素办公室是一个独立的 Antumi 插件。它把可读取的普通会话显示成像素办公室里的员工，并根据会话状态切换动画。

## 第一版功能

- 像素风办公室页面
- 显示普通会话对应的智能体、会话标题和当前状态
- 工作中、启动中、等待输入、空闲、失败和中断动画
- 监听会话创建、归档、回合结束和等待输入事件
- 页面回到前台时自动刷新
- 不访问网络，不读写本机文件，不读取会话内容

## 开发

    npm install
    npm run check

构建结果在 dist/plugin/，ZIP 在 dist/antumi-plugin-pixel-office-0.1.2.zip。

在 Antumi 的「设置 → 插件 → 开发者模式」里加载 dist/plugin/，或从其他位置安装生成的 ZIP。

## 状态映射

| 会话状态 | 办公室动作 |
| --- | --- |
| running | 敲键盘 |
| starting | 启动中 |
| waiting | 举手等待 |
| idle | 轻微呼吸 |
| stopped 且上一回合失败 | 冒烟 |
| stopped 且上一回合中断 | 趴桌 |

插件只显示插件 API 允许读取的普通会话。聊天平台会话、部分团队成员会话和已归档会话不会进入办公室。

## CI

GitHub Actions 会执行类型检查、打包、页面包校验和插件市场规则扫描。发布时推送匹配 package.json 版本的 vX.Y.Z 标签。
