import akshare as ak
import pandas as pd

# 获取完整股票列表
df = ak.stock_info_a_code_name()

# 显示信息
print(f"总共 {len(df)} 只股票")
# print("\n前20只股票预览：")
# print(df.head(20))

# 保存到CSV文件
df.to_csv('A_stock_list.csv', index=False, encoding='utf-8-sig')
print("✅ 已保存到 A_stock_list.csv")

# 保存到Excel文件
df.to_excel('A_stock_list.xlsx', index=False, engine='openpyxl')
print("✅ 已保存到 A_stock_list.xlsx")

# 可选：显示保存的文件信息
# import os
# file_size_csv = os.path.getsize('A_stock_list.csv') / 1024  # KB
# file_size_xlsx = os.path.getsize('A_stock_list.xlsx') / 1024  # KB
# print(f"CSV文件大小: {file_size_csv:.2f} KB")
# print(f"Excel文件大小: {file_size_xlsx:.2f} KB")