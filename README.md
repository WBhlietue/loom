# Loom — GitHub Pages 站点

这是 `pages` 分支，只包含 Loom 的静态站点（不包含语言实现本身）：

| 文件 | 内容 |
| --- | --- |
| `index.html` | 产品介绍页：特性、语言速览、作品展示、示例列表 |
| `manual.html` | 开始手册：安装、CLI/REPL、语言速览、模块、工具链、项目结构、FAQ |
| `playground.html` + `dist/loom.bundle.js` | 浏览器演练场（11 个内嵌示例） |
| `style.css` | 站点样式（零依赖，深色主题，响应式） |
| `assets/` | 图标与示例作品（raytrace.png、nbody.svg、sort.svg、primes.svg） |

站点内容对应 `master` 分支的 **v2.83.0**。

## 更新站点

从 `master` 复制最新产物到本分支后提交推送：

```powershell
git checkout pages
Copy-Item ..\dunno\playground.html .
Copy-Item ..\dunno\dist\loom.bundle.js dist\
Copy-Item ..\dunno\artifacts\raytrace.png,..\dunno\artifacts\nbody.svg,..\dunno\artifacts\sort.svg,..\dunno\artifacts\primes.svg assets\
git add -A
git commit -m "site: refresh from master"
git push origin pages
```

GitHub Pages 设置为 `pages` 分支根目录（`/`）。
