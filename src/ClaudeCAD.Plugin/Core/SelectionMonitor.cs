using System;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.DatabaseServices;
using ClaudeCAD.IPC;

namespace ClaudeCAD.Core
{
    /// <summary>
    /// Monitors AutoCAD events and fires typed events consumed by the IPC dispatcher.
    /// Attach once per plugin session; detach on shutdown.
    /// </summary>
    public sealed class SelectionMonitor : IDisposable
    {
        private Document? _doc;
        private Database? _db;

        public event EventHandler<DrawingContextPayload>? DrawingChanged;
        public event EventHandler<SelectionPayload>?      SelectionChanged;

        public void Attach()
        {
            Application.DocumentManager.DocumentActivated   += OnDocumentActivated;
            Application.DocumentManager.DocumentCreated     += OnDocumentActivated;
            Application.DocumentManager.DocumentDestroyed   += OnDocumentClosed;

            var current = Application.DocumentManager.MdiActiveDocument;
            if (current != null)
                AttachToDocument(current);
        }

        public void Detach()
        {
            Application.DocumentManager.DocumentActivated   -= OnDocumentActivated;
            Application.DocumentManager.DocumentCreated     -= OnDocumentActivated;
            Application.DocumentManager.DocumentDestroyed   -= OnDocumentClosed;
            DetachFromDocument();
        }

        private void AttachToDocument(Document doc)
        {
            DetachFromDocument();

            _doc = doc;
            _db  = doc.Database;

            _doc.ImpliedSelectionChanged    += OnImpliedSelectionChanged;
            _db.ObjectAppended              += OnDatabaseModified;
            _db.ObjectErased                += OnDatabaseModified;
            _db.ObjectModified              += OnDatabaseModified;
        }

        private void DetachFromDocument()
        {
            if (_doc != null)
            {
                _doc.ImpliedSelectionChanged -= OnImpliedSelectionChanged;
                _doc = null;
            }
            if (_db != null)
            {
                _db.ObjectAppended -= OnDatabaseModified;
                _db.ObjectErased   -= OnDatabaseModified;
                _db.ObjectModified -= OnDatabaseModified;
                _db = null;
            }
        }

        private void OnDocumentActivated(object sender, DocumentCollectionEventArgs e)
        {
            if (e.Document != null)
            {
                AttachToDocument(e.Document);
                FireDrawingChanged();
            }
        }

        private void OnDocumentClosed(object sender, DocumentDestroyedEventArgs e)
        {
            DetachFromDocument();
            DrawingChanged?.Invoke(this, new DrawingContextPayload { FileName = "(no document)" });
        }

        private void OnImpliedSelectionChanged(object sender, EventArgs e)
        {
            try
            {
                var doc = Application.DocumentManager.MdiActiveDocument;
                if (doc == null) return;

                var executor = new AutoCADCommandExecutor();
                var result   = executor.GetCurrentSelection();

                SelectionChanged?.Invoke(this, new SelectionPayload { Objects = result.Objects });
            }
            catch { /* swallow — selection events can fire at unsafe times */ }
        }

        private void OnDatabaseModified(object sender, EventArgs e) => FireDrawingChanged();

        private void FireDrawingChanged()
        {
            try
            {
                var ctx = DrawingContextProvider.GetContext();
                DrawingChanged?.Invoke(this, ctx);
            }
            catch { }
        }

        public void Dispose() => Detach();
    }
}
