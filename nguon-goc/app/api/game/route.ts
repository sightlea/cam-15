export function POST() {
  return Response.json(
    { message: "Phiên bản cũ đã đóng. Mở trang chủ Cảm. để tiếp tục." },
    { status: 410 },
  );
}
