import type * as monacoEditor from "monaco-editor";
import type { MonacoNamespace } from "./types";

export function registerEmmetCompletionProviders(monacoNS: MonacoNamespace): void {
  const createCompletionItems = (
    abbreviations: Array<{ label: string; insertText: string; detail?: string }>,
    monaco: MonacoNamespace,
    position: monacoEditor.Position
  ): monacoEditor.languages.CompletionItem[] => {
    return abbreviations.map((item) => ({
      label: item.label,
      kind: monaco.languages.CompletionItemKind.Snippet,
      insertText: item.insertText,
      insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
      detail: item.detail || "Emmet Abbreviation",
      sortText: "0",
      range: new monaco.Range(
        position.lineNumber,
        position.column,
        position.lineNumber,
        position.column
      )
    }));
  };

  // HTML Abbreviations
  monacoNS.languages.registerCompletionItemProvider("html", {
    provideCompletionItems: (model, position) => {
      const abbreviations = [
        // Boilerplate
        { label: "!", insertText: `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>Document</title>\n</head>\n<body>\n  $0\n</body>\n</html>`, detail: "HTML5 Boilerplate" },
        { label: "html:5", insertText: `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>Document</title>\n</head>\n<body>\n  $0\n</body>\n</html>`, detail: "HTML5 Boilerplate" },
        
        // Document Structure
        { label: "html", insertText: "<html>\n  <head>\n    <title>$0</title>\n  </head>\n  <body>\n    \n  </body>\n</html>" },
        { label: "head", insertText: "<head>\n  <title>$0</title>\n</head>" },
        { label: "body", insertText: "<body>\n  $0\n</body>" },
        { label: "title", insertText: "<title>$0</title>" },
        { label: "meta", insertText: "<meta name=\"$0\" content=\"\" />" },
        { label: "meta:utf", insertText: "<meta charset=\"UTF-8\" />" },
        { label: "meta:vp", insertText: "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />" },
        { label: "link", insertText: "<link rel=\"stylesheet\" href=\"$0\" />" },
        { label: "link:css", insertText: "<link rel=\"stylesheet\" href=\"$0.css\" />" },
        { label: "script", insertText: "<script src=\"$0\"></script>" },
        { label: "script:src", insertText: "<script src=\"$0\"></script>" },
        
        // Text
        { label: "p", insertText: "<p>$0</p>" },
        { label: "h1", insertText: "<h1>$0</h1>" },
        { label: "h2", insertText: "<h2>$0</h2>" },
        { label: "h3", insertText: "<h3>$0</h3>" },
        { label: "h4", insertText: "<h4>$0</h4>" },
        { label: "h5", insertText: "<h5>$0</h5>" },
        { label: "h6", insertText: "<h6>$0</h6>" },
        { label: "strong", insertText: "<strong>$0</strong>" },
        { label: "em", insertText: "<em>$0</em>" },
        { label: "b", insertText: "<b>$0</b>" },
        { label: "i", insertText: "<i>$0</i>" },
        { label: "u", insertText: "<u>$0</u>" },
        { label: "s", insertText: "<s>$0</s>" },
        { label: "mark", insertText: "<mark>$0</mark>" },
        { label: "small", insertText: "<small>$0</small>" },
        { label: "del", insertText: "<del>$0</del>" },
        { label: "ins", insertText: "<ins>$0</ins>" },
        { label: "sub", insertText: "<sub>$0</sub>" },
        { label: "sup", insertText: "<sup>$0</sup>" },
        { label: "br", insertText: "<br>" },
        { label: "hr", insertText: "<hr>" },
        
        // Lists
        { label: "ul", insertText: "<ul>\n  <li>$0</li>\n</ul>" },
        { label: "ol", insertText: "<ol>\n  <li>$0</li>\n</ol>" },
        { label: "li", insertText: "<li>$0</li>" },
        { label: "dl", insertText: "<dl>\n  <dt>$0</dt>\n  <dd></dd>\n</dl>" },
        { label: "dt", insertText: "<dt>$0</dt>" },
        { label: "dd", insertText: "<dd>$0</dd>" },
        
        // Links & Media
        { label: "a", insertText: "<a href=\"$0\"></a>" },
        { label: "a:link", insertText: "<a href=\"http://$0\"></a>" },
        { label: "a:mail", insertText: "<a href=\"mailto:$0\"></a>" },
        { label: "img", insertText: "<img src=\"$0\" alt=\"\" />" },
        { label: "picture", insertText: "<picture>\n  <source srcset=\"$0\" />\n  <img src=\"\" alt=\"\" />\n</picture>" },
        { label: "source", insertText: "<source src=\"$0\" />" },
        { label: "video", insertText: "<video controls src=\"$0\"></video>" },
        { label: "audio", insertText: "<audio controls src=\"$0\"></audio>" },
        { label: "iframe", insertText: "<iframe src=\"$0\" frameborder=\"0\"></iframe>" },
        
        // Tables
        { label: "table", insertText: "<table>\n  <thead>\n    <tr>\n      <th>$0</th>\n    </tr>\n  </thead>\n  <tbody>\n    <tr>\n      <td></td>\n    </tr>\n  </tbody>\n</table>" },
        { label: "thead", insertText: "<thead>\n  <tr>\n    <th>$0</th>\n  </tr>\n</thead>" },
        { label: "tbody", insertText: "<tbody>\n  <tr>\n    <td>$0</td>\n  </tr>\n</tbody>" },
        { label: "tfoot", insertText: "<tfoot>\n  <tr>\n    <td>$0</td>\n  </tr>\n</tfoot>" },
        { label: "tr", insertText: "<tr>\n  <td>$0</td>\n</tr>" },
        { label: "th", insertText: "<th>$0</th>" },
        { label: "td", insertText: "<td>$0</td>" },
        { label: "caption", insertText: "<caption>$0</caption>" },
        
        // Forms
        { label: "form", insertText: "<form action=\"$0\" method=\"post\">\n  \n</form>" },
        { label: "input", insertText: "<input type=\"$0\" />" },
        { label: "input:text", insertText: "<input type=\"text\" name=\"$0\" />" },
        { label: "input:pass", insertText: "<input type=\"password\" name=\"$0\" />" },
        { label: "input:email", insertText: "<input type=\"email\" name=\"$0\" />" },
        { label: "input:number", insertText: "<input type=\"number\" name=\"$0\" />" },
        { label: "input:file", insertText: "<input type=\"file\" name=\"$0\" />" },
        { label: "input:checkbox", insertText: "<input type=\"checkbox\" name=\"$0\" />" },
        { label: "input:radio", insertText: "<input type=\"radio\" name=\"$0\" />" },
        { label: "input:submit", insertText: "<input type=\"submit\" value=\"$0\" />" },
        { label: "input:reset", insertText: "<input type=\"reset\" value=\"$0\" />" },
        { label: "input:button", insertText: "<input type=\"button\" value=\"$0\" />" },
        { label: "input:hidden", insertText: "<input type=\"hidden\" name=\"$0\" />" },
        { label: "textarea", insertText: "<textarea name=\"$0\" id=\"\" cols=\"30\" rows=\"10\"></textarea>" },
        { label: "select", insertText: "<select name=\"$0\" id=\"\">\n  <option value=\"\">$1</option>\n</select>" },
        { label: "option", insertText: "<option value=\"$0\">$1</option>" },
        { label: "button", insertText: "<button type=\"button\">$0</button>" },
        { label: "fieldset", insertText: "<fieldset>\n  <legend>$0</legend>\n  \n</fieldset>" },
        { label: "legend", insertText: "<legend>$0</legend>" },
        { label: "label", insertText: "<label for=\"$0\">$1</label>" },
        
        // Semantic HTML5
        { label: "header", insertText: "<header>\n  $0\n</header>" },
        { label: "nav", insertText: "<nav>\n  <ul>\n    <li><a href=\"#\">$0</a></li>\n  </ul>\n</nav>" },
        { label: "main", insertText: "<main>\n  $0\n</main>" },
        { label: "article", insertText: "<article>\n  $0\n</article>" },
        { label: "section", insertText: "<section>\n  $0\n</section>" },
        { label: "aside", insertText: "<aside>\n  $0\n</aside>" },
        { label: "footer", insertText: "<footer>\n  $0\n</footer>" },
        { label: "figure", insertText: "<figure>\n  <img src=\"$0\" alt=\"\" />\n  <figcaption></figcaption>\n</figure>" },
        { label: "figcaption", insertText: "<figcaption>$0</figcaption>" },
        { label: "details", insertText: "<details>\n  <summary>$0</summary>\n  \n</details>" },
        { label: "summary", insertText: "<summary>$0</summary>" },
        { label: "dialog", insertText: "<dialog>\n  $0\n</dialog>" },
        { label: "time", insertText: "<time datetime=\"$0\">$1</time>" },
        { label: "progress", insertText: "<progress value=\"$0\" max=\"100\"></progress>" },
        { label: "meter", insertText: "<meter value=\"$0\" min=\"0\" max=\"100\"></meter>" },
        
        // Common Patterns
        { label: "div", insertText: "<div>\n  $0\n</div>" },
        { label: "span", insertText: "<span>$0</span>" },
        { label: "div.container", insertText: "<div class=\"container\">\n  $0\n</div>" },
        { label: "div.row", insertText: "<div class=\"row\">\n  $0\n</div>" },
        { label: "div.col", insertText: "<div class=\"col\">\n  $0\n</div>" },
        { label: "ul>li*3", insertText: "<ul>\n  <li>$0</li>\n  <li></li>\n  <li></li>\n</ul>" },
        { label: "ul>li*5", insertText: "<ul>\n  <li>$0</li>\n  <li></li>\n  <li></li>\n  <li></li>\n  <li></li>\n</ul>" },
        { label: "ol>li*3", insertText: "<ol>\n  <li>$0</li>\n  <li></li>\n  <li></li>\n</ol>" },
        { label: "table>tr*3>td*2", insertText: "<table>\n  <tr>\n    <td>$0</td>\n    <td></td>\n  </tr>\n  <tr>\n    <td></td>\n    <td></td>\n  </tr>\n  <tr>\n    <td></td>\n    <td></td>\n  </tr>\n</table>" },
        { label: "form>input*4", insertText: "<form action=\"\">\n  <input type=\"text\" />\n  <input type=\"text\" />\n  <input type=\"text\" />\n  <input type=\"submit\" />\n</form>" },
        { label: "nav>ul>li*5>a", insertText: "<nav>\n  <ul>\n    <li><a href=\"#\">$0</a></li>\n    <li><a href=\"#\"></a></li>\n    <li><a href=\"#\"></a></li>\n    <li><a href=\"#\"></a></li>\n    <li><a href=\"#\"></a></li>\n  </ul>\n</nav>" },
        { label: ".container", insertText: "<div class=\"container\">\n  $0\n</div>" },
        { label: ".row", insertText: "<div class=\"row\">\n  $0\n</div>" },
        { label: ".col", insertText: "<div class=\"col\">\n  $0\n</div>" },
        { label: "#header", insertText: "<div id=\"header\">\n  $0\n</div>" },
        { label: "#content", insertText: "<div id=\"content\">\n  $0\n</div>" },
        { label: "#footer", insertText: "<div id=\"footer\">\n  $0\n</div>" },
        { label: "#sidebar", insertText: "<div id=\"sidebar\">\n  $0\n</div>" },
        { label: ".card", insertText: "<div class=\"card\">\n  <div class=\"card-header\">$0</div>\n  <div class=\"card-body\"></div>\n  <div class=\"card-footer\"></div>\n</div>" },
        { label: ".btn", insertText: "<button class=\"btn\">$0</button>" },
        { label: ".btn-primary", insertText: "<button class=\"btn btn-primary\">$0</button>" },
        { label: ".btn-secondary", insertText: "<button class=\"btn btn-secondary\">$0</button>" },
        { label: ".alert", insertText: "<div class=\"alert alert-$0\">\n  \n</div>" },
        { label: ".badge", insertText: "<span class=\"badge\">$0</span>" },
      ];
      
      return {
        suggestions: createCompletionItems(abbreviations, monacoNS, position)
      };
    },
  });

  // JSX/TSX Abbreviations
  const jsxAbbreviations = [
    { label: "div", insertText: "<div>\n  $0\n</div>" },
    { label: "span", insertText: "<span>$0</span>" },
    { label: "p", insertText: "<p>$0</p>" },
    { label: "h1", insertText: "<h1>$0</h1>" },
    { label: "h2", insertText: "<h2>$0</h2>" },
    { label: "h3", insertText: "<h3>$0</h3>" },
    { label: "h4", insertText: "<h4>$0</h4>" },
    { label: "h5", insertText: "<h5>$0</h5>" },
    { label: "h6", insertText: "<h6>$0</h6>" },
    { label: "button", insertText: "<button>$0</button>" },
    { label: "a", insertText: "<a href=\"$0\">$1</a>" },
    { label: "img", insertText: "<img src=\"$0\" alt=\"\" />" },
    { label: "input", insertText: "<input type=\"$0\" />" },
    { label: "textarea", insertText: "<textarea>$0</textarea>" },
    { label: "select", insertText: "<select>\n  <option>$0</option>\n</select>" },
    { label: "label", insertText: "<label>$0</label>" },
    { label: "div.container", insertText: "<div className=\"container\">\n  $0\n</div>" },
    { label: "div.row", insertText: "<div className=\"row\">\n  $0\n</div>" },
    { label: "div.col", insertText: "<div className=\"col\">\n  $0\n</div>" },
    { label: "button.btn", insertText: "<button className=\"btn\">$0</button>" },
    { label: "div.card", insertText: "<div className=\"card\">\n  <div className=\"card-header\">$0</div>\n  <div className=\"card-body\"></div>\n  <div className=\"card-footer\"></div>\n</div>" },
    { label: "ul>li*3", insertText: "<ul>\n  <li>$0</li>\n  <li></li>\n  <li></li>\n</ul>" },
    { label: "div>p", insertText: "<div>\n  <p>$0</p>\n</div>" },
    { label: "section>div*2", insertText: "<section>\n  <div>$0</div>\n  <div></div>\n</section>" },
    { label: "Fragment", insertText: "<>\n  $0\n</>" },
  ];

  monacoNS.languages.registerCompletionItemProvider("javascriptreact", {
    provideCompletionItems: (model, position) => ({
      suggestions: createCompletionItems(jsxAbbreviations, monacoNS, position)
    }),
  });

  monacoNS.languages.registerCompletionItemProvider("typescriptreact", {
    provideCompletionItems: (model, position) => ({
      suggestions: createCompletionItems(jsxAbbreviations, monacoNS, position)
    }),
  });

  // CSS Abbreviations
  const cssAbbreviations = [
    // Margins
    { label: "m", insertText: "margin: $0;" },
    { label: "mt", insertText: "margin-top: $0;" },
    { label: "mr", insertText: "margin-right: $0;" },
    { label: "mb", insertText: "margin-bottom: $0;" },
    { label: "ml", insertText: "margin-left: $0;" },
    { label: "mx", insertText: "margin-left: $0; margin-right: $0;" },
    { label: "my", insertText: "margin-top: $0; margin-bottom: $0;" },
    
    // Padding
    { label: "p", insertText: "padding: $0;" },
    { label: "pt", insertText: "padding-top: $0;" },
    { label: "pr", insertText: "padding-right: $0;" },
    { label: "pb", insertText: "padding-bottom: $0;" },
    { label: "pl", insertText: "padding-left: $0;" },
    { label: "px", insertText: "padding-left: $0; padding-right: $0;" },
    { label: "py", insertText: "padding-top: $0; padding-bottom: $0;" },
    
    // Width & Height
    { label: "w", insertText: "width: $0;" },
    { label: "w:100", insertText: "width: 100%;" },
    { label: "w:100p", insertText: "width: 100%;" },
    { label: "w:50p", insertText: "width: 50%;" },
    { label: "h", insertText: "height: $0;" },
    { label: "h:100", insertText: "height: 100%;" },
    { label: "h:100p", insertText: "height: 100%;" },
    { label: "h:50p", insertText: "height: 50%;" },
    { label: "min-w", insertText: "min-width: $0;" },
    { label: "max-w", insertText: "max-width: $0;" },
    { label: "min-h", insertText: "min-height: $0;" },
    { label: "max-h", insertText: "max-height: $0;" },
    
    // Colors
    { label: "c", insertText: "color: $0;" },
    { label: "c:red", insertText: "color: red;" },
    { label: "c:blue", insertText: "color: blue;" },
    { label: "c:green", insertText: "color: green;" },
    { label: "c:black", insertText: "color: black;" },
    { label: "c:white", insertText: "color: white;" },
    { label: "c:gray", insertText: "color: gray;" },
    { label: "bg", insertText: "background: $0;" },
    { label: "bg:c", insertText: "background-color: $0;" },
    { label: "bg:red", insertText: "background-color: red;" },
    { label: "bg:blue", insertText: "background-color: blue;" },
    { label: "bg:green", insertText: "background-color: green;" },
    { label: "bg:linear", insertText: "background: linear-gradient($0);" },
    { label: "bg:image", insertText: "background-image: url($0);" },
    { label: "bg:cover", insertText: "background-size: cover;" },
    { label: "bg:contain", insertText: "background-size: contain;" },
    { label: "bg:no-repeat", insertText: "background-repeat: no-repeat;" },
    { label: "bg:center", insertText: "background-position: center;" },
    
    // Font
    { label: "ff", insertText: "font-family: $0;" },
    { label: "ff:arial", insertText: "font-family: Arial, sans-serif;" },
    { label: "ff:helvetica", insertText: "font-family: Helvetica, Arial, sans-serif;" },
    { label: "ff:mono", insertText: "font-family: monospace;" },
    { label: "fs", insertText: "font-size: $0;" },
    { label: "fs:12", insertText: "font-size: 12px;" },
    { label: "fs:14", insertText: "font-size: 14px;" },
    { label: "fs:16", insertText: "font-size: 16px;" },
    { label: "fs:18", insertText: "font-size: 18px;" },
    { label: "fs:20", insertText: "font-size: 20px;" },
    { label: "fs:24", insertText: "font-size: 24px;" },
    { label: "fs:32", insertText: "font-size: 32px;" },
    { label: "fs:48", insertText: "font-size: 48px;" },
    { label: "fs:64", insertText: "font-size: 64px;" },
    { label: "fw", insertText: "font-weight: $0;" },
    { label: "fw:400", insertText: "font-weight: 400;" },
    { label: "fw:500", insertText: "font-weight: 500;" },
    { label: "fw:600", insertText: "font-weight: 600;" },
    { label: "fw:700", insertText: "font-weight: 700;" },
    { label: "fw:bold", insertText: "font-weight: bold;" },
    { label: "fw:normal", insertText: "font-weight: normal;" },
    { label: "lh", insertText: "line-height: $0;" },
    { label: "lh:1.5", insertText: "line-height: 1.5;" },
    { label: "ta", insertText: "text-align: $0;" },
    { label: "ta:center", insertText: "text-align: center;" },
    { label: "ta:left", insertText: "text-align: left;" },
    { label: "ta:right", insertText: "text-align: right;" },
    { label: "td", insertText: "text-decoration: $0;" },
    { label: "td:none", insertText: "text-decoration: none;" },
    { label: "td:underline", insertText: "text-decoration: underline;" },
    { label: "tt", insertText: "text-transform: $0;" },
    { label: "tt:uppercase", insertText: "text-transform: uppercase;" },
    { label: "tt:lowercase", insertText: "text-transform: lowercase;" },
    { label: "tt:capitalize", insertText: "text-transform: capitalize;" },
    
    // Border
    { label: "b", insertText: "border: $0;" },
    { label: "b:1px", insertText: "border: 1px solid $0;" },
    { label: "b:2px", insertText: "border: 2px solid $0;" },
    { label: "b:none", insertText: "border: none;" },
    { label: "bt", insertText: "border-top: $0;" },
    { label: "br", insertText: "border-right: $0;" },
    { label: "bb", insertText: "border-bottom: $0;" },
    { label: "bl", insertText: "border-left: $0;" },
    { label: "bd", insertText: "border-color: $0;" },
    { label: "bs", insertText: "border-style: $0;" },
    { label: "bs:solid", insertText: "border-style: solid;" },
    { label: "bs:dashed", insertText: "border-style: dashed;" },
    { label: "bs:dotted", insertText: "border-style: dotted;" },
    { label: "bw", insertText: "border-width: $0;" },
    { label: "bw:1", insertText: "border-width: 1px;" },
    { label: "bw:2", insertText: "border-width: 2px;" },
    
    // Border Radius
    { label: "br", insertText: "border-radius: $0;" },
    { label: "br:4", insertText: "border-radius: 4px;" },
    { label: "br:8", insertText: "border-radius: 8px;" },
    { label: "br:50%", insertText: "border-radius: 50%;" },
    { label: "br:50p", insertText: "border-radius: 50%;" },
    
    // Position
    { label: "pos", insertText: "position: $0;" },
    { label: "pos:relative", insertText: "position: relative;" },
    { label: "pos:absolute", insertText: "position: absolute;" },
    { label: "pos:fixed", insertText: "position: fixed;" },
    { label: "pos:sticky", insertText: "position: sticky;" },
    { label: "t", insertText: "top: $0;" },
    { label: "t:0", insertText: "top: 0;" },
    { label: "r", insertText: "right: $0;" },
    { label: "r:0", insertText: "right: 0;" },
    { label: "b", insertText: "bottom: $0;" },
    { label: "b:0", insertText: "bottom: 0;" },
    { label: "l", insertText: "left: $0;" },
    { label: "l:0", insertText: "left: 0;" },
    { label: "z", insertText: "z-index: $0;" },
    { label: "z:10", insertText: "z-index: 10;" },
    { label: "z:100", insertText: "z-index: 100;" },
    { label: "z:999", insertText: "z-index: 999;" },
    { label: "z:9999", insertText: "z-index: 9999;" },
    
    // Display
    { label: "d", insertText: "display: $0;" },
    { label: "d:block", insertText: "display: block;" },
    { label: "d:inline", insertText: "display: inline;" },
    { label: "d:inline-block", insertText: "display: inline-block;" },
    { label: "d:flex", insertText: "display: flex;" },
    { label: "d:inline-flex", insertText: "display: inline-flex;" },
    { label: "d:grid", insertText: "display: grid;" },
    { label: "d:none", insertText: "display: none;" },
    { label: "v", insertText: "visibility: $0;" },
    { label: "v:hidden", insertText: "visibility: hidden;" },
    { label: "v:visible", insertText: "visibility: visible;" },
    { label: "op", insertText: "opacity: $0;" },
    { label: "op:0", insertText: "opacity: 0;" },
    { label: "op:0.5", insertText: "opacity: 0.5;" },
    { label: "op:1", insertText: "opacity: 1;" },
    
    // Flexbox
    { label: "f", insertText: "flex: $0;" },
    { label: "f:1", insertText: "flex: 1;" },
    { label: "fd", insertText: "flex-direction: $0;" },
    { label: "fd:row", insertText: "flex-direction: row;" },
    { label: "fd:column", insertText: "flex-direction: column;" },
    { label: "fw", insertText: "flex-wrap: $0;" },
    { label: "fw:wrap", insertText: "flex-wrap: wrap;" },
    { label: "fw:nowrap", insertText: "flex-wrap: nowrap;" },
    { label: "jc", insertText: "justify-content: $0;" },
    { label: "jc:center", insertText: "justify-content: center;" },
    { label: "jc:flex-start", insertText: "justify-content: flex-start;" },
    { label: "jc:flex-end", insertText: "justify-content: flex-end;" },
    { label: "jc:space-between", insertText: "justify-content: space-between;" },
    { label: "jc:space-around", insertText: "justify-content: space-around;" },
    { label: "jc:space-evenly", insertText: "justify-content: space-evenly;" },
    { label: "ai", insertText: "align-items: $0;" },
    { label: "ai:center", insertText: "align-items: center;" },
    { label: "ai:flex-start", insertText: "align-items: flex-start;" },
    { label: "ai:flex-end", insertText: "align-items: flex-end;" },
    { label: "ai:stretch", insertText: "align-items: stretch;" },
    { label: "ac", insertText: "align-content: $0;" },
    { label: "g", insertText: "gap: $0;" },
    { label: "g:10", insertText: "gap: 10px;" },
    { label: "g:20", insertText: "gap: 20px;" },
    
    // Other
    { label: "ov", insertText: "overflow: $0;" },
    { label: "ov:hidden", insertText: "overflow: hidden;" },
    { label: "ov:auto", insertText: "overflow: auto;" },
    { label: "ov:scroll", insertText: "overflow: scroll;" },
    { label: "out", insertText: "outline: $0;" },
    { label: "out:none", insertText: "outline: none;" },
    { label: "cur", insertText: "cursor: $0;" },
    { label: "cur:pointer", insertText: "cursor: pointer;" },
    { label: "cur:default", insertText: "cursor: default;" },
    { label: "cur:text", insertText: "cursor: text;" },
    { label: "box", insertText: "box-sizing: $0;" },
    { label: "box:border-box", insertText: "box-sizing: border-box;" },
    { label: "shadow", insertText: "box-shadow: $0;" },
    { label: "shadow:1", insertText: "box-shadow: 0 2px 4px rgba(0,0,0,0.1);" },
    { label: "shadow:2", insertText: "box-shadow: 0 4px 8px rgba(0,0,0,0.15);" },
    { label: "shadow:3", insertText: "box-shadow: 0 8px 16px rgba(0,0,0,0.2);" },
    { label: "tr", insertText: "transition: $0;" },
    { label: "tr:all", insertText: "transition: all 0.3s ease;" },
    
    // Pseudo
    { label: ":hover", insertText: "&:hover {\n  $0\n}" },
    { label: ":focus", insertText: "&:focus {\n  $0\n}" },
    { label: ":active", insertText: "&:active {\n  $0\n}" },
    { label: "::before", insertText: "&::before {\n  content: '';\n  $0\n}" },
    { label: "::after", insertText: "&::after {\n  content: '';\n  $0\n}" },
    { label: "::placeholder", insertText: "&::placeholder {\n  $0\n}" },
    
    // Media Queries
    { label: "@media", insertText: "@media (${0:min-width: 768px}) {\n  \n}" },
    { label: "@media:mobile", insertText: "@media (max-width: 767px) {\n  $0\n}" },
    { label: "@media:tablet", insertText: "@media (min-width: 768px) and (max-width: 1023px) {\n  $0\n}" },
    { label: "@media:desktop", insertText: "@media (min-width: 1024px) {\n  $0\n}" },
    { label: "@media:dark", insertText: "@media (prefers-color-scheme: dark) {\n  $0\n}" },
    { label: "@media:light", insertText: "@media (prefers-color-scheme: light) {\n  $0\n}" },
  ];

  monacoNS.languages.registerCompletionItemProvider("css", {
    provideCompletionItems: (model, position) => ({
      suggestions: createCompletionItems(cssAbbreviations, monacoNS, position)
    }),
  });

  monacoNS.languages.registerCompletionItemProvider("scss", {
    provideCompletionItems: (model, position) => ({
      suggestions: createCompletionItems(cssAbbreviations, monacoNS, position)
    }),
  });

  monacoNS.languages.registerCompletionItemProvider("less", {
    provideCompletionItems: (model, position) => ({
      suggestions: createCompletionItems(cssAbbreviations, monacoNS, position)
    }),
  });
}