# 「职策」内部职场语料输入格式规范（Corpus Format Spec v1.2）

> **隐私与壁垒说明**：`corpus/books/` 中的语料仅作为内部知识引擎使用，**不会在用户界面展示书房、书名、章节名或原书摘录**，对话提示词也会对来源做严格脱敏处理；仅在开启「开发模式」时可透视具体命中章节与打分矩阵，便于你测试调优并在后续平滑迁移至后端。

---

## 选章引擎与按需加载机制

1. **并行概率选章（默认 `gemini-decision-1`）**：调用 Google Decisions API (`POST https://generativelanguage.googleapis.com/v1beta/decisions`)，在单次前向推理中对语料库所有章节并行计算相关性概率（`noul`）与置信度（`confidence`），0 输出 Token、毫秒级完成选章；如未填 Decision API Key，则自动回退使用 OpenAI 兼容对话模型选章。
2. **章节正文按需加载（Lazy Chunk）**：仅当章节入选后，才按需加载对应正文并注入精读上下文，不拖慢首屏。

---

## 目录结构与文件格式

将整理好的书籍按「文件夹 + Markdown 章节」格式放入根目录 `corpus/books/`（支持 `npm run dev` 热更新）：

```text
corpus/books/
└── my-book-slug/
    ├── book.json
    └── chapters/
        ├── 01-chapter-one.md
        └── 02-chapter-two.md
```

### 1. 书籍元数据：`book.json`

```json
{
  "id": "upward-management",
  "title": "向上管理实战手册",
  "author": "林致远",
  "category": "向上管理",
  "tags": ["汇报沟通", "预期对齐", "需求博弈"],
  "summary": "60~150 字说明全书核心方法论与解决的职场痛点。"
}
```

### 2. 章节文件：`chapters/01-xxx.md`

顶部 YAML Frontmatter 写得越具体，`gemini-decision-1` 选章打分越精准：

```markdown
---
id: push-back-and-priorities
order: 2
title: 老板临时加塞需求，如何优雅说“不”与重新排序
summary: 解决上级频繁临时派活导致过载的困局，提供“承接-摊牌-给选项”三步法。
scenarios:
  - 老板经常下班前或周中突然加塞紧急需求，打乱原有工作计划
  - 手头已经排满高优先级项目，直接拒绝怕显得不配合，硬接又肯定崩盘
keywords:
  - 临时加塞
  - 拒绝老板
  - 优先级排序
takeaways:
  - 不要说“我做不了”，而要把冲突客观化为时间容量有限，请老板定夺先后顺序
---

（章节正文 Markdown，保留核心框架、具体对话话术与避坑要点）
```

---

## 校验命令

每次放入或修改书籍后运行：

```bash
npm run validate:corpus
```
