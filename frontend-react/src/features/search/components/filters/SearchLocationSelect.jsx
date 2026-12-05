import { ConfigProvider, Select } from 'antd'

import useLocationOptions from '../../hooks/useLocationOptions.js'

function SearchLocationSelect({ value = '', onChange }) {
  const options = useLocationOptions(value)
  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#133e44',
          colorText: '#133e44',
          colorBorder: '#d7e1df',
          borderRadius: 9,
          controlHeight: 44,
          fontFamily: 'FixelText, sans-serif',
        },
      }}
    >
      <Select
        id="location-filter"
        aria-label="Населений пункт"
        className="search-location-select"
        value={value || undefined}
        options={options}
        placeholder="Усі населені пункти"
        showSearch
        allowClear
        optionFilterProp="label"
        filterOption={(input, option) =>
          String(option?.label || '').toLocaleLowerCase('uk-UA').includes(input.toLocaleLowerCase('uk-UA'))
        }
        onChange={(nextValue) => onChange?.(nextValue || '')}
        optionRender={(option) => (
          <span className="flex justify-between gap-3">
            <span>{option.label}</span>
            {option.data?.count ? <span className="opacity-60">{option.data.count}</span> : null}
          </span>
        )}
        notFoundContent="Населений пункт не знайдено"
        popupMatchSelectWidth
      />
    </ConfigProvider>
  )
}

export default SearchLocationSelect
