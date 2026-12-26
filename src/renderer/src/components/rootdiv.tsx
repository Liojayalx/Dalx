import { useEffect, useState } from "react"

interface RootDivProps {
  children: React.ReactNode
  [key: string]: any
}

function RootDiv({ children, ...props }: RootDivProps): React.ReactElement {
  const [style, setStyle] = useState({
    opacity: 0,
    transform: "translateY(12px)",
    transition:
      "opacity 0.3s cubic-bezier(0.075,0.82,0.165,1), transform 0.3s cubic-bezier(0.075,0.82,0.165,1)",
  })

  useEffect(() => {
    const timeout = setTimeout(() => {
      setStyle((prev) => ({
        ...prev,
        opacity: 1,
        transform: "translateY(0)",
      }))
    }, 10)

    return () => {
      setStyle((prev) => ({
        ...prev,
        opacity: 0,
        transform: "translateY(12px)",
      }))
      clearTimeout(timeout)
    }
  }, [])

  return (
    <div
      style={{
        ...style,
        flex: 1,
        minHeight: 0,
        overflow: "hidden auto",
      }}
      {...props}
    >
      {children}
    </div>
  )
}

export default RootDiv
