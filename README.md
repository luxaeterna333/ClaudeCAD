# ClaudeCAD

AI-копилот для AutoCAD. Floating palette с Claude AI внутри AutoCAD.

## Структура проекта

```
ClaudeCAD/
├── src/
│   ├── ClaudeCAD.Plugin/   # C# .NET плагин для AutoCAD
│   └── ClaudeCAD.UI/       # React + TypeScript UI (WebView2)
```

## Быстрый старт

### 1. UI (React)

```bash
cd src/ClaudeCAD.UI
npm install
npm run dev        # dev server на :5173
npm run build      # production build → dist/
```

### 2. Plugin (C#)

```bash
# Убедись что WebView2 Runtime установлен
# Установи AutoCAD SDK (accoremgd.dll, acdbmgd.dll, acmgd.dll)

cd src/ClaudeCAD.Plugin
dotnet build -c Debug
```

### 3. Загрузка в AutoCAD

```
NETLOAD → выбери ClaudeCAD.Plugin.dll
CLAUDECAD  (или  CCAD)  → открыть/закрыть панель
```

## Команды AutoCAD

| Команда      | Действие                        |
|-------------|----------------------------------|
| `CLAUDECAD` | Открыть/закрыть панель           |
| `CCAD`      | Короткий алиас                   |
| `CCAD_SHOW` | Показать панель                  |
| `CCAD_HIDE` | Скрыть панель                    |

## API

Использует `https://api.wellflow.dev/v1/messages` с моделью `claude-sonnet-4-6`.

## Поддерживаемые версии

- AutoCAD 2022–2024 → .NET Framework 4.8
- AutoCAD 2025–2026 → требует пересборки под .NET 8

## Архитектура

```
AutoCAD .NET Plugin
  └── WPF PaletteSet
        └── WebView2
              └── React UI
                    ↕ IPC (JSON messages)
              └── MessageDispatcher
                    ├── AutoCADCommandExecutor  → AutoCAD API
                    ├── SelectionMonitor        → Drawing events
                    └── AIService               → Claude API (SSE streaming)
```
