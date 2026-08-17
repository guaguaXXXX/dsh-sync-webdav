# dsh-sync-webdav

WebDAV 云同步插件 for DeepSeek Harness — 通过 WebDAV 协议同步 DSH 配置、会话历史、附件到坚果云（JiaGuoYun）等 WebDAV 云存储。

## 同步内容

| 内容 | 本地路径 | 云端路径 |
|------|---------|---------|
| 会话历史 (JSONL.zstd) | `~/.dsh/sessions/<project>/<id>/` | `/sessions/<project>/<id>/` |
| 设置 | `~/.dsh/settings.yaml` | `/config/settings.yaml` |
| 附件 | `~/.dsh/attachments/v1/objects/` | `/attachments/v1/objects/` |
| Profile 配置 | `~/.dsh/profiles/web/package.json` 等 | `/profiles/web/` |
| Agent Presets | `~/.dsh/.agent-presets/` | `/presets/` |
| Pet | `~/.dsh/pet.json` | `/config/pet.json` |

**不同步：** `.credentials.yaml`、`node_modules/`、临时文件、本地缓存。

## 配置

编辑 `~/.dsh/sync-webdav.yaml`：

```yaml
remoteUrl: "https://dav.jianguoyun.com/dav/DSH-sync/"
username: "your@email.com"
password: "your-password"
syncSessions: true
syncSettings: true
syncAttachments: true
syncProfiles: true
syncPresets: true
syncPet: true
autoSync: false          # 自动同步
syncIntervalMin: 5       # 自动同步间隔（分钟）
```

## 使用

在 DSH 会话中使用：

```
/sync-webdav push      # 推送到云端
/sync-webdav status    # 查看同步状态
/sync-webdav test      # 测试连接
```

## 安装

```
dsh plugin --profile web add file:<path-to-dsh-sync-webdav>
```
