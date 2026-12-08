let command;

export async function activate(c2x) {
  command = await c2x.commands.registerCommand(
    'c2x.fileexplorertools.showWorkspaceInfo',
    async () => {
      const workspace = await c2x.workspace.getRoot();
      if (!workspace) {
        await c2x.window.showWarningMessage('Open a workspace to inspect its files.');
        return;
      }

      const [files, document] = await Promise.all([
        c2x.workspace.listFiles(),
        c2x.editor.getActiveTextDocument().catch(() => null),
      ]);
      const editorDetails = document
        ? ` Active editor: ${document.fileName} (${document.languageId}).`
        : ' No text document is active.';
      const fileNames = files.slice(0, 5).map((file) => file.path).join(', ');
      await c2x.window.showInformationMessage(
        `Workspace: ${workspace}. ${files.length} files and folders found. Files: ${fileNames || 'none'}.${editorDetails}`,
      );
    },
  );
}

export async function deactivate() {
  command?.dispose();
  command = undefined;
}
