// swift scripts/convert-functional-note.swift <Functional Note directory> <new bundle.json>
import AppKit

struct Document: Codable {
    var columns: [Data]
    var color: Int
    // Same restricted decoder as Functional Note's Library.swift.
    static let classes: [AnyClass] = [NSAttributedString.self, NSTextAttachment.self, NSFont.self,
        NSColor.self, NSParagraphStyle.self, NSTextTable.self, NSTextTableBlock.self, NSImage.self,
        NSNumber.self, NSString.self, NSDictionary.self, NSArray.self, NSData.self, FileWrapper.self,
        NSValue.self, NSURL.self, NSTextTab.self, NSShadow.self]
    static func decode(_ data: Data) throws -> NSAttributedString {
        guard let text = try NSKeyedUnarchiver.unarchivedObject(ofClasses: classes, from: data) as? NSAttributedString
        else { throw CocoaError(.fileReadCorruptFile) }
        return text
    }
}
typealias Block = [String:Any]
func block(_ name: String, _ children: [Block]) -> Block { ["type":name, "content":children] }
func list(_ lines: [(Int,[Block])], _ cursor: inout Int, _ level: Int) -> Block {
    var items: [Block] = []
    while cursor < lines.count && lines[cursor].0 >= level {
        var content = lines[cursor].0 == level ? lines[cursor].1 : [block("paragraph",[])]
        if lines[cursor].0 == level { cursor += 1 }
        if cursor < lines.count && lines[cursor].0 > level {
            content.append(list(lines,&cursor,level+1))
        }
        items.append(block("listItem",content))
    }
    return block("bulletList",items)
}
func convert(_ data:Data) throws -> Block {
    let text = try Document.decode(data), s = text.string as NSString
    var result:[Block] = [], bullets:[(Int,[Block])] = [], cells:[Block] = []
    var lastTable:NSTextTable?
    func flush() {
        var cursor = 0
        if !bullets.isEmpty { result.append(list(bullets,&cursor,0)); bullets = [] }
        if !cells.isEmpty {
            var rows:[Block] = []
            for i in stride(from:0,to:cells.count,by:2) {
                rows.append(block("tableRow",Array(cells[i..<min(i+2,cells.count)])))
            }
            result.append(block("table",rows))
            cells = []
        }
    }
    var offset = 0
    while offset < s.length {
        let attributes = text.attributes(at:offset,effectiveRange:nil)
        var span = NSRange()
        if text.attribute(.init("FunctionalNoteCode"),at:offset,longestEffectiveRange:&span,in:NSRange(location:0,length:s.length)) != nil {
            flush()
            var code = s.substring(with:span)
            if code.last == "\n" { code.removeLast() }
            result.append(block("codeBlock",code.isEmpty ? [] : [["type":"text","text":code]]))
            offset = NSMaxRange(span)
            continue
        }
        var end = 0, stop = 0
        s.getLineStart(nil,end:&end,contentsEnd:&stop,for:NSRange(location:offset,length:0))
        let style = attributes[.paragraphStyle] as? NSParagraphStyle
        let table = (style?.textBlocks.first as? NSTextTableBlock)?.table
        let level = attributes[.init("FunctionalNoteListLevel")] as? Int
        if level != nil && s.substring(with:NSRange(location:offset,length:stop-offset)).hasPrefix("• ") { offset += 2 }
        let heading = (attributes[.font] as? NSFont)?.pointSize == 27
        var parts:[Block] = [], runs:[Block] = []
        func finish() {
            var paragraph = block(heading ? "heading" : "paragraph",runs)
            if heading { paragraph["attrs"] = ["level":2] }
            parts.append(paragraph)
            runs = []
        }
        var failed = false
        text.enumerateAttributes(in:NSRange(location:offset,length:stop-offset)) { attrs,r,_ in
            if let attachment = attrs[.attachment] as? NSTextAttachment {
                if !runs.isEmpty { finish() }
                guard let bytes = attachment.image?.tiffRepresentation,
                      let png = NSBitmapImageRep(data:bytes)?.representation(using:.png,properties:[:]) else { failed = true; return }
                let width = (attrs[.init("FunctionalNoteImageWidth")] as? NSNumber)?.doubleValue ?? Double(attachment.bounds.width)
                let values:Block = ["src":"data:image/png;base64,"+png.base64EncodedString(),"width":width]
                parts.append(["type":"image","attrs":values])
            } else {
                var run:Block = ["type":"text","text":s.substring(with:r)]
                if !heading, let font = attrs[.font] as? NSFont, font.fontDescriptor.symbolicTraits.contains(.bold) {
                    run["marks"] = [["type":"bold"]]
                }
                runs.append(run)
            }
        }
        if failed { throw CocoaError(.fileReadCorruptFile) }
        if !runs.isEmpty || parts.isEmpty { finish() }
        if let table {
            if table !== lastTable { flush() }
            cells.append(block("tableCell",parts))
        } else if let level {
            if !cells.isEmpty { flush() }
            if parts.first?["type"] as? String != "paragraph" { parts.insert(block("paragraph",[]),at:0) }
            bullets.append((max(0,min(6,level)),parts))
        } else {
            flush()
            result.append(contentsOf:parts)
        }
        lastTable = table
        offset = end
    }
    flush()
    if result.isEmpty || text.string.last == "\n" { result.append(block("paragraph",[])) }
    return block("doc",result)
}

func run() throws {
    guard CommandLine.arguments.count == 3 else {
        print("Usage: swift scripts/convert-functional-note.swift <library folder> <new bundle.json>")
        exit(2)
    }
    let root = URL(fileURLWithPath:CommandLine.arguments[1])
    let url = root.appendingPathComponent("Library.json")
    guard var catalog = try JSONSerialization.jsonObject(with:Data(contentsOf:url)) as? Block,
          let items = catalog["items"] as? [Block] else {throw CocoaError(.fileReadCorruptFile)}
    var output:[Block] = [], errors:[String] = []
    for var item in items {
        guard let raw = item["id"] as? String, let id = UUID(uuidString:raw) else { throw CocoaError(.fileReadCorruptFile) }
        if item["kind"] as? String == "note" {
            do {
                let doc = try PropertyListDecoder().decode(Document.self,from:Data(contentsOf:root.appendingPathComponent(id.uuidString+".note")))
                guard doc.columns.count == 2, (0...12).contains(doc.color) else { throw CocoaError(.fileReadCorruptFile) }
                item["color"] = doc.color
                item["columns"] = try doc.columns.map(convert)
            } catch {
                errors.append("Skipped \(raw): \(error.localizedDescription)")
                continue
            }
        }
        if item["tint"] == nil { item["tint"] = [1,4,5,6,2,4,5,3][max(0,item["icon"] as? Int ?? 0)%8] }
        output.append(item)
    }
    catalog["items"] = output
    catalog["errors"] = errors
    let bundle = try JSONSerialization.data(withJSONObject:catalog,options:[.sortedKeys,.withoutEscapingSlashes])
    try bundle.write(to:URL(fileURLWithPath:CommandLine.arguments[2]),options:.withoutOverwriting)
    print("Converted \(output.count) items. \(errors.count) failures.")
    for error in errors { print(error) }
}
do { try run() } catch { print(error.localizedDescription);exit(1) }
