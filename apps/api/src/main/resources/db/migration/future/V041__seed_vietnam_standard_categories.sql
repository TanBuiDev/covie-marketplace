-- V041: Seed Vietnam standard categories and dynamic attributes
-- Compliant with docs/operations/migration-lineages.md (placed in db/migration/future/)

insert into categories(id, parent_id, name, slug, catalog_type, status, sort_order, deleted_at, version) values
-- Root 1: Ẩm thực & Món ngon
('c0000000-0000-0000-0000-000000000001', null, 'Ẩm thực & Món ngon', 'am-thuc-mon-ngon', 'PRODUCT', 'ACTIVE', 1, null, 0),
('c0000000-0000-0000-0000-000000000011', 'c0000000-0000-0000-0000-000000000001', 'Đồ ăn tươi sống & sơ chế', 'do-an-tuoi-song-so-che', 'PRODUCT', 'ACTIVE', 1, null, 0),
('c0000000-0000-0000-0000-000000000012', 'c0000000-0000-0000-0000-000000000001', 'Món nấu chín & Ăn liền', 'mon-nau-chin-an-lien', 'PRODUCT', 'ACTIVE', 2, null, 0),
('c0000000-0000-0000-0000-000000000013', 'c0000000-0000-0000-0000-000000000001', 'Bánh ngọt & Tráng miệng', 'banh-ngot-trang-mieng', 'PRODUCT', 'ACTIVE', 3, null, 0),

-- Root 2: Nông sản & Thực phẩm sạch
('c0000000-0000-0000-0000-000000000002', null, 'Nông sản & Thực phẩm sạch', 'nong-san-thuc-pham-sach', 'PRODUCT', 'ACTIVE', 2, null, 0),
('c0000000-0000-0000-0000-000000000021', 'c0000000-0000-0000-0000-000000000002', 'Rau củ quả hữu cơ', 'rau-cu-qua-huu-co', 'PRODUCT', 'ACTIVE', 1, null, 0),
('c0000000-0000-0000-0000-000000000022', 'c0000000-0000-0000-0000-000000000002', 'Gạo & Ngũ cốc sạch', 'gao-ngu-coc-sach', 'PRODUCT', 'ACTIVE', 2, null, 0),
('c0000000-0000-0000-0000-000000000023', 'c0000000-0000-0000-0000-000000000002', 'Trái cây đặc sản vùng miền', 'trai-cay-dac-san', 'PRODUCT', 'ACTIVE', 3, null, 0),

-- Root 3: Đồ uống & Giải khát
('c0000000-0000-0000-0000-000000000003', null, 'Đồ uống & Giải khát', 'do-uong-giai-khat', 'PRODUCT', 'ACTIVE', 3, null, 0),
('c0000000-0000-0000-0000-000000000031', 'c0000000-0000-0000-0000-000000000003', 'Trà sữa & Cà phê pha sẵn', 'tra-sua-ca-phe-pha-san', 'PRODUCT', 'ACTIVE', 1, null, 0),
('c0000000-0000-0000-0000-000000000032', 'c0000000-0000-0000-0000-000000000003', 'Nước ép & Sinh tố tươi', 'nuoc-ep-sinh-to-tuoi', 'PRODUCT', 'ACTIVE', 2, null, 0),
('c0000000-0000-0000-0000-000000000033', 'c0000000-0000-0000-0000-000000000003', 'Trà búp & Cà phê hạt/rang xay', 'tra-bup-ca-phe-hat', 'PRODUCT', 'ACTIVE', 3, null, 0),

-- Root 4: Bách hóa & Đồ gia dụng
('c0000000-0000-0000-0000-000000000004', null, 'Bách hóa & Đồ gia dụng', 'bach-hoa-do-gia-dung', 'PRODUCT', 'ACTIVE', 4, null, 0),
('c0000000-0000-0000-0000-000000000041', 'c0000000-0000-0000-0000-000000000004', 'Chăm sóc nhà cửa & Giặt xả', 'cham-soc-nha-cua-giat-xa', 'PRODUCT', 'ACTIVE', 1, null, 0),
('c0000000-0000-0000-0000-000000000042', 'c0000000-0000-0000-0000-000000000004', 'Đồ dùng nhà bếp & Tiện ích', 'do-dung-nha-bep-tien-ich', 'PRODUCT', 'ACTIVE', 2, null, 0),

-- Root 5: Thời trang & Phụ kiện
('c0000000-0000-0000-0000-000000000005', null, 'Thời trang & Phụ kiện', 'thoi-trang-phu-kien', 'PRODUCT', 'ACTIVE', 5, null, 0),
('c0000000-0000-0000-0000-000000000051', 'c0000000-0000-0000-0000-000000000005', 'Quần áo nam nữ', 'quan-ao-nam-nu', 'PRODUCT', 'ACTIVE', 1, null, 0),
('c0000000-0000-0000-0000-000000000052', 'c0000000-0000-0000-0000-000000000005', 'Giày dép & Phụ kiện', 'giay-dep-phu-kien', 'PRODUCT', 'ACTIVE', 2, null, 0),

-- Root 6: Dịch vụ Đời sống & Sửa chữa
('c0000000-0000-0000-0000-000000000006', null, 'Dịch vụ Đời sống & Sửa chữa', 'dich-vu-doi-song-sua-chua', 'SERVICE', 'ACTIVE', 6, null, 0),
('c0000000-0000-0000-0000-000000000061', 'c0000000-0000-0000-0000-000000000006', 'Giúp việc & Vệ sinh nhà cửa', 'giup-viec-ve-sinh-nha-cua', 'SERVICE', 'ACTIVE', 1, null, 0),
('c0000000-0000-0000-0000-000000000062', 'c0000000-0000-0000-0000-000000000006', 'Sửa chữa điện nước & Khóa', 'sua-chua-dien-nuoc-khoa', 'SERVICE', 'ACTIVE', 2, null, 0),
('c0000000-0000-0000-0000-000000000063', 'c0000000-0000-0000-0000-000000000006', 'Chăm sóc & Trông giữ thú cưng', 'cham-soc-thu-cung', 'SERVICE', 'ACTIVE', 3, null, 0)
on conflict(id) do nothing;

-- Thuộc tính động cho Ẩm thực (Món nấu chín & Bánh ngọt)
insert into category_attributes(id, category_id, name, attribute_key, data_type, is_required, is_filterable, sort_order) values
('a0000000-0000-0000-0000-000000000101', 'c0000000-0000-0000-0000-000000000012', 'Hạn sử dụng', 'expiry_info', 'TEXT', true, false, 1),
('a0000000-0000-0000-0000-000000000102', 'c0000000-0000-0000-0000-000000000012', 'Cách bảo quản', 'preservation_method', 'SINGLE_SELECT', true, true, 2),
('a0000000-0000-0000-0000-000000000103', 'c0000000-0000-0000-0000-000000000012', 'Món chay', 'is_vegetarian', 'BOOLEAN', false, true, 3),
('a0000000-0000-0000-0000-000000000104', 'c0000000-0000-0000-0000-000000000012', 'Thành phần chính', 'ingredients', 'TEXT', false, false, 4),

('a0000000-0000-0000-0000-000000000111', 'c0000000-0000-0000-0000-000000000013', 'Hạn sử dụng', 'expiry_info', 'TEXT', true, false, 1),
('a0000000-0000-0000-0000-000000000112', 'c0000000-0000-0000-0000-000000000013', 'Cách bảo quản', 'preservation_method', 'SINGLE_SELECT', true, true, 2),
('a0000000-0000-0000-0000-000000000113', 'c0000000-0000-0000-0000-000000000013', 'Khối lượng (gram)', 'weight_gram', 'NUMBER', false, false, 3),

-- Thuộc tính động cho Nông sản (Rau củ & Gạo)
('a0000000-0000-0000-0000-000000000201', 'c0000000-0000-0000-0000-000000000021', 'Chứng nhận tiêu chuẩn', 'certification', 'SINGLE_SELECT', false, true, 1),
('a0000000-0000-0000-0000-000000000202', 'c0000000-0000-0000-0000-000000000021', 'Vùng trồng / Xuất xứ', 'origin_province', 'TEXT', true, true, 2),
('a0000000-0000-0000-0000-000000000203', 'c0000000-0000-0000-0000-000000000021', 'Khối lượng đóng gói (gram)', 'package_weight_gram', 'NUMBER', true, false, 3),

-- Thuộc tính động cho Đồ uống (Trà sữa & Cà phê)
('a0000000-0000-0000-0000-000000000301', 'c0000000-0000-0000-0000-000000000031', 'Dung tích (ml)', 'volume_ml', 'NUMBER', true, false, 1),
('a0000000-0000-0000-0000-000000000302', 'c0000000-0000-0000-0000-000000000031', 'Mức độ ngọt', 'sweetness_level', 'SINGLE_SELECT', false, false, 2),
('a0000000-0000-0000-0000-000000000303', 'c0000000-0000-0000-0000-000000000031', 'Mức đá', 'ice_level', 'SINGLE_SELECT', false, false, 3),

-- Thuộc tính động cho Thời trang (Quần áo)
('a0000000-0000-0000-0000-000000000501', 'c0000000-0000-0000-0000-000000000051', 'Kích cỡ', 'size', 'SINGLE_SELECT', true, true, 1),
('a0000000-0000-0000-0000-000000000502', 'c0000000-0000-0000-0000-000000000051', 'Màu sắc', 'color', 'TEXT', true, true, 2),
('a0000000-0000-0000-0000-000000000503', 'c0000000-0000-0000-0000-000000000051', 'Chất liệu vải', 'fabric_material', 'TEXT', false, false, 3),

-- Thuộc tính động cho Dịch vụ (Giúp việc & Vệ sinh)
('a0000000-0000-0000-0000-000000000601', 'c0000000-0000-0000-0000-000000000061', 'Thời lượng ca dịch vụ (giờ)', 'duration_hours', 'NUMBER', true, false, 1),
('a0000000-0000-0000-0000-000000000602', 'c0000000-0000-0000-0000-000000000061', 'Phạm vi công việc', 'service_scope', 'TEXT', true, false, 2)
on conflict(id) do nothing;

-- Options cho thuộc tính dạng Select
insert into category_attribute_options(id, category_attribute_id, option_value, sort_order) values
-- Bảo quản (Món nấu chín)
('b0000000-0000-0000-0000-000000000101', 'a0000000-0000-0000-0000-000000000102', 'Nhiệt độ phòng', 1),
('b0000000-0000-0000-0000-000000000102', 'a0000000-0000-0000-0000-000000000102', 'Ngăn mát tủ lạnh', 2),
('b0000000-0000-0000-0000-000000000103', 'a0000000-0000-0000-0000-000000000102', 'Ngăn đông đá', 3),

-- Bảo quản (Bánh ngọt)
('b0000000-0000-0000-0000-000000000111', 'a0000000-0000-0000-0000-000000000112', 'Nhiệt độ phòng', 1),
('b0000000-0000-0000-0000-000000000112', 'a0000000-0000-0000-0000-000000000112', 'Ngăn mát tủ lạnh', 2),

-- Chứng nhận (Nông sản)
('b0000000-0000-0000-0000-000000000201', 'a0000000-0000-0000-0000-000000000201', 'VietGAP', 1),
('b0000000-0000-0000-0000-000000000202', 'a0000000-0000-0000-0000-000000000201', 'GlobalGAP', 2),
('b0000000-0000-0000-0000-000000000203', 'a0000000-0000-0000-0000-000000000201', 'Hữu cơ (Organic)', 3),
('b0000000-0000-0000-0000-000000000204', 'a0000000-0000-0000-0000-000000000201', 'OCOP 3-5 sao', 4),
('b0000000-0000-0000-0000-000000000205', 'a0000000-0000-0000-0000-000000000201', 'Canh tác tự nhiên', 5),

-- Độ ngọt (Đồ uống)
('b0000000-0000-0000-0000-000000000301', 'a0000000-0000-0000-0000-000000000302', '0% (Không đường)', 1),
('b0000000-0000-0000-0000-000000000302', 'a0000000-0000-0000-0000-000000000302', '30% (Ít ngọt)', 2),
('b0000000-0000-0000-0000-000000000303', 'a0000000-0000-0000-0000-000000000302', '50% (Vừa phải)', 3),
('b0000000-0000-0000-0000-000000000304', 'a0000000-0000-0000-0000-000000000302', '100% (Bình thường)', 4),

-- Mức đá (Đồ uống)
('b0000000-0000-0000-0000-000000000311', 'a0000000-0000-0000-0000-000000000303', 'Không đá', 1),
('b0000000-0000-0000-0000-000000000312', 'a0000000-0000-0000-0000-000000000303', 'Ít đá', 2),
('b0000000-0000-0000-0000-000000000313', 'a0000000-0000-0000-0000-000000000303', 'Đá riêng', 3),
('b0000000-0000-0000-0000-000000000314', 'a0000000-0000-0000-0000-000000000303', 'Bình thường', 4),

-- Kích cỡ (Thời trang)
('b0000000-0000-0000-0000-000000000501', 'a0000000-0000-0000-0000-000000000501', 'Free Size', 1),
('b0000000-0000-0000-0000-000000000502', 'a0000000-0000-0000-0000-000000000501', 'S', 2),
('b0000000-0000-0000-0000-000000000503', 'a0000000-0000-0000-0000-000000000501', 'M', 3),
('b0000000-0000-0000-0000-000000000504', 'a0000000-0000-0000-0000-000000000501', 'L', 4),
('b0000000-0000-0000-0000-000000000505', 'a0000000-0000-0000-0000-000000000501', 'XL', 5),
('b0000000-0000-0000-0000-000000000506', 'a0000000-0000-0000-0000-000000000501', 'XXL', 6)
on conflict(id) do nothing;
