#include <iostream>
#include <sstream>
#include <string>
#include <utility>
template<class... T> void nova_print(T&&... values) { ((std::cout << std::forward<T>(values) << " "), ...); std::cout << "\n"; }
template<class T> std::string nova_str(const T& value) { std::ostringstream out; out << value; return out.str(); }
double nova_addition(double nova_a, double nova_b);
double nova_addition(double nova_a, double nova_b) {
    return (nova_a + nova_b);
}

int main() {
    double const nova_resultat = nova_addition(20, 22);
    std::string const nova_message = ("Réponse : " + nova_str(nova_resultat));
    nova_print(nova_message);
    return 0;
}
