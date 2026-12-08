let command;

export async function activate(c2x) {
  command = await c2x.commands.registerCommand('c2x.hello.sayHello', async () => {
    await c2x.window.showInformationMessage('Hello from the native C2X extension host!');
  });
}

export async function deactivate() {
  command?.dispose();
  command = undefined;
}
