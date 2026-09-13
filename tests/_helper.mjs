// 極簡測試工具：不裝任何套件，Node 直接跑。
// 每個測試檔呼叫 createSuite() 拿到自己獨立的一組，彼此不干擾。

export function createSuite(suiteName) {
  const cases = [];

  const test = (name, fn) => cases.push({ name, fn });

  const run = async () => {
    let passed = 0;
    const failures = [];

    for (const c of cases) {
      try {
        await c.fn();
        passed++;
      } catch (err) {
        failures.push({ name: c.name, err });
      }
    }

    console.log(`【${suiteName}】${passed}/${cases.length} 通過`);
    for (const f of failures) {
      console.log(`  ❌ ${f.name}\n     ${f.err.message}`);
    }

    return { suiteName, total: cases.length, passed, failed: failures.length };
  };

  return { test, run };
}

export function eq(actual, expected, msg = '值不相符') {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error(`${msg}\n     預期：${e}\n     實際：${a}`);
  }
}

export function ok(value, msg = '應為 true') {
  if (!value) throw new Error(msg);
}
