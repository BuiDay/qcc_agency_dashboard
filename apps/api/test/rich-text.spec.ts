import { richTextToPlain, sanitizeRichText } from '../src/common/utils/rich-text';

describe('Nội dung định dạng (mô tả task, bình luận)', () => {
  it('bỏ script, thuộc tính sự kiện, javascript: link; link mở tab mới', () => {
    const html = sanitizeRichText('<p onclick="x()">Chào <strong>bạn</strong><script>alert(1)</script> <a href="javascript:alert(1)">x</a> <a href="https://qcc.vn">web</a></p>');
    expect(html).not.toMatch(/script|onclick|javascript/);
    expect(html).toContain('<strong>bạn</strong>');
    expect(html).toContain('<a href="https://qcc.vn" target="_blank" rel="noopener noreferrer nofollow">web</a>');
  });

  it('ảnh chỉ nhận tệp của hệ thống hoặc https', () => {
    const id = '0123456789abcdef01234567';
    expect(sanitizeRichText(`<p>a</p><img src="/dashboard/api/files/${id}" alt="x">`)).toContain(`/dashboard/api/files/${id}`);
    expect(sanitizeRichText('<p>a</p><img src="http://evil/x.png">')).toBe('<p>a</p>');
    expect(sanitizeRichText('<img src="data:image/png;base64,AAAA">')).toBe('');
    // Chỉ có ảnh (không chữ) vẫn hợp lệ
    expect(sanitizeRichText(`<p><img src="/api/files/${id}"></p>`)).toContain('img');
  });

  it('văn bản thường → đoạn <p>, giữ xuống dòng, thoát ký tự; rỗng → ""', () => {
    expect(sanitizeRichText('Dòng 1\nDòng 2\n\na < b')).toBe('<p>Dòng 1<br>Dòng 2</p><p>a &lt; b</p>');
    expect(sanitizeRichText('<p>  </p><p></p>')).toBe('');
    expect(richTextToPlain('<p>Xin &amp; chào</p><ul><li>Một</li></ul>')).toBe('Xin & chào\nMột');
  });
});
