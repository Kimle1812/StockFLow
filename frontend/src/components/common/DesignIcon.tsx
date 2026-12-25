const assets = import.meta.glob<string>('../../assets/design/*.svg', { eager: true, import: 'default', query: '?url' })

export default function DesignIcon({ name }: { name: string }) {
  return <img className="design-icon" src={assets[`../../assets/design/${name}.svg`]} alt="" />
}
