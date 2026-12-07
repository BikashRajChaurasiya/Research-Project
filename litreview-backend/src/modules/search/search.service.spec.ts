import { buildPublicationDateFilter } from './search.service';

describe('buildPublicationDateFilter', () => {
  it('includes both ends when a closed year range is configured', () => {
    expect(buildPublicationDateFilter(2018, 2024)).toBe(
      'from_publication_date:2018-01-01,to_publication_date:2024-12-31',
    );
  });

  it('supports a start year without an end year', () => {
    expect(buildPublicationDateFilter(2018, null)).toBe(
      'from_publication_date:2018-01-01',
    );
  });

  it('supports an end year without a start year', () => {
    expect(buildPublicationDateFilter(null, 2024)).toBe(
      'to_publication_date:2024-12-31',
    );
  });

  it('omits the date filter when neither bound is configured', () => {
    expect(buildPublicationDateFilter(null, null)).toBeNull();
  });
});
