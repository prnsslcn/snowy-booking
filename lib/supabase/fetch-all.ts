// Supabase(PostgREST)는 한 번에 최대 1,000행만 돌려준다(max_rows). 집계처럼 전부 필요한 조회는
// 이걸로 1,000행씩 끝까지 읽는다. 쪽이 밀리지 않게 page 쿼리에는 고유 열 정렬(.order('id'))을 꼭 넣는다.
const PAGE = 1000;

type Page<T> = { data: T[] | null; error: { message: string } | null };

export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<Page<T>>): Promise<Page<T>> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) return { data: null, error };
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return { data: out, error: null };
  }
}
