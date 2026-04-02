# ImitateBaiduPan

该项目是一个使用 Element Plus + VUE3 构建的一个仿新版百度云网盘前端项目。


主要包含下面的功能：
- 文件上传功能：文件切片上传。
- 文件放回收站：文件删除后会进入回收站，可以恢复或者彻底删除。
- 文件预览功能：实现了常见功能的预览，包括：文档文件（docx, pdf, excel）、代码文件、图片文件、视频文件、音频文件。

前端技术：vite vue + axios + pinia + router + js + Element Plus


## 自定义项目

See [Vite Configuration Reference](https://vitejs.dev/config/).

## 项目初始化

```sh
npm install
```

### 编译运行

```sh
npm run dev
```

### 编译构建

```sh
npm run build
```

### 代码格式化 [ESLint](https://eslint.org/)

```sh
npm run lint
```

## 简易部署（让别人电脑可访问）

项目已提供 Docker Compose 版本的一键部署文件，适合部署到云服务器。

1. 准备服务器（推荐 Ubuntu），安装 Docker 与 Docker Compose。
2. 进入部署目录，复制环境变量模板：

```sh
cd deploy
cp .env.deploy.example .env.deploy
```

3. 编辑 `deploy/.env.deploy`，至少配置 MySQL 与 SMTP 参数。
4. 启动服务：

```sh
docker compose --env-file .env.deploy -f docker-compose.yml up -d --build
```

5. 打开浏览器访问：

```text
http://<服务器IP>/mypan/
```

说明：
- 前端由 Nginx 托管，API 通过 `/mypan-api` 转发到后端。
- MySQL、后端上传目录、后端业务存储均使用 Docker Volume 持久化。
- 如需 HTTPS，可在外层加 Caddy 或 Nginx+certbot。
