import { memo } from "react"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"

/** An AI's answer. HTML in it is only shown as text, and pictures aren't loaded from the internet. */
export default memo(function Answer({ text }: { text: string }) {
  return (
    <div className="ai-text select-text">
      <Markdown
        remarkPlugins={[remarkGfm]}
        disallowedElements={["img"]}
        components={{
          a: ({ href, children }) => (
            <a href={href} title={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {text}
      </Markdown>
    </div>
  )
})
