import { SetHead, SetRow, SetGroupHeader, SetSegmented, Toggle, Select } from '../SettingsShell'
import { useSettingsStore } from '@/store/settings'

export function DraftingPage() {
  const s = useSettingsStore(st => st.settings)
  const update = useSettingsStore(st => st.update)
  const save = useSettingsStore(st => st.save)
  const u = (patch: Parameters<typeof update>[0]) => { update(patch); save() }

  return (
    <>
      <SetHead title="Правила черчения" sub="Стандарты, которым ClaudeCAD следует при создании объектов." />
      <SetRow title="Единицы измерения"
        control={<SetSegmented value={s.units} options={['мм', 'см', 'м', 'дюйм']} onChange={v => u({ units: v as typeof s.units })} />} />
      <SetRow title="Точность" sub="Количество знаков после запятой в размерах и координатах"
        control={<SetSegmented value={s.precision} options={['0', '0.0', '0.00', '0.000']} onChange={v => u({ precision: v as typeof s.precision })} />} />
      <SetRow title="Стандарт оформления"
        control={<Select value={s.standard} options={['ГОСТ 2.307', 'ISO 129', 'DIN 406', 'ANSI Y14.5']} onChange={v => u({ standard: v })} />} />

      <SetGroupHeader>Слои</SetGroupHeader>
      <SetRow title="Соглашение о префиксах" sub="A-/M-/E- для архитектуры, механики и электрики"
        control={<Toggle on={s.layerPrefixes} onChange={v => u({ layerPrefixes: v })} />} />
      <SetRow title="Запрещать рисование на слое 0" sub="Если включено, ИИ предупредит и предложит создать новый слой"
        control={<Toggle on={s.noLayer0Drawing} onChange={v => u({ noLayer0Drawing: v })} />} />
      <SetRow title="Слой по умолчанию для новых объектов"
        control={<Select value={s.defaultLayer} options={['A-WALL', 'A-DOOR', '0', 'текущий']} onChange={v => u({ defaultLayer: v })} />} />

      <SetGroupHeader>Стили</SetGroupHeader>
      <SetRow title="Размерный стиль" sub="Используется командой Smart Dimension"
        control={<Select value={s.dimStyle} options={['ARCH-DIM', 'MECH-DIM', 'STANDARD']} onChange={v => u({ dimStyle: v })} />} />
      <SetRow title="Текстовый стиль"
        control={<Select value={s.textStyle} options={['TXT-02', 'STANDARD', 'TITLE-BLOCK']} onChange={v => u({ textStyle: v })} />} />
      <SetRow title="Тип линий по умолчанию"
        control={<Select value={s.lineType} options={['CONTINUOUS', 'HIDDEN', 'CENTER', 'DASHED']} onChange={v => u({ lineType: v })} />} />
      <SetRow title="Толщина линии"
        control={<Select value={s.lineWeight} options={['0.13 мм', '0.25 мм', '0.35 мм', '0.50 мм']} onChange={v => u({ lineWeight: v })} />} last />
    </>
  )
}
