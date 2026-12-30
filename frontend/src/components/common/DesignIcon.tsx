const assets = import.meta.glob<string>('../../assets/design/*.svg', { eager: true, import: 'default', query: '?url' })

export default function DesignIcon({ name, monochrome = false }: { name: string; monochrome?: boolean }) {
  const source = assets[`../../assets/design/${name}.svg`]
  if (monochrome) {
    return <span className="design-icon dashboard-icon" style={{ maskImage: `url("${source}")` }} aria-hidden="true" />
  }
  return <img className="design-icon" src={source} alt="" />
}
